"""Coleta comunicados oficiais de swap cambial. Não confunde resultado com anúncio."""

import argparse
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import runpy
import sys
import unicodedata
from urllib.error import URLError
from urllib.request import urlopen
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

FEED = "https://www.bcb.gov.br/api/feed/app/demaisnormativos/atosecomunicados"
DETAIL = "https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Comunicado&numero="
DETAIL_JSON = "https://www.bcb.gov.br/api/conteudo/app/normativos/exibeoutrasnormas?p1=Comunicado&p2="
DETAIL_BATCH = 4
DETAIL_TIMEOUT = 10
DETAIL_RETRY = timedelta(minutes=30)
NS = {"atom": "http://www.w3.org/2005/Atom"}
BRASILIA = ZoneInfo("America/Sao_Paulo")
LIMIT = 512 * 1024


class HTMLText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def normalized(text):
    return "".join(c for c in unicodedata.normalize("NFD", text.casefold())
                   if not unicodedata.combining(c))


def parse_feed(blob, return_cursor=False):
    if len(blob) > LIMIT or re.search(rb"<!\s*(?:DOCTYPE|ENTITY)", blob, re.I):
        raise ValueError("XML do Banco Central não permitido")
    doc = ET.fromstring(blob)
    entries = doc.findall("atom:entry", NS)
    if doc.tag != "{http://www.w3.org/2005/Atom}feed" or not entries:
        raise ValueError("Feed de Atos e Comunicados vazio ou inválido")
    out = {}
    for entry in entries:
        title = entry.findtext("atom:title", default="", namespaces=NS)
        match = re.fullmatch(r"BC - Comunicado N[°º]\s+([\d.]+) de (\d{2}/\d{2}/\d{4})", title)
        if not match:
            continue
        number = match.group(1).replace(".", "")
        # O link do feed deve corresponder ao mesmo comunicado e ao domínio oficial.
        url = DETAIL + number
        alternate = url.replace("tipo=Comunicado&numero=" + number, "numero=" + number + "&tipo=Comunicado")
        if not any(el.get("href") in (url, alternate) for el in entry.findall("atom:link", NS)):
            continue
        txt = HTMLText()
        txt.feed(entry.findtext("atom:content", default="", namespaces=NS))
        subject = " ".join(" ".join(txt.parts).split())
        key = normalized(subject)
        if not re.search(r"\bswap\b", key) or not re.search(r"leil(?:ao|oes)|oferta publica", key):
            continue
        if re.search(r"\b(?:cancelamento|retificacao|retifica|altera)\b", key):
            phase = "atualizacao"
        elif "resultado" in key:
            phase = "resultado"
        elif "oferta publica" in key or "condicoes" in key:
            phase = "anuncio"
        elif "realizacao de leil" in key or "abertura" in key:
            phase = "abertura"
        else:
            continue
        roll = bool(re.search(r"\b(?:para fins de rolagem|rolagem d[oe]s? vencimentos?)\b", key))
        extra = bool(re.search(r"\b(?:extraordinari[oa]s?|novas colocacoes)\b", key))
        purpose = "mista" if roll and extra else "extraordinaria" if extra else "rolagem" if roll else "nao-informada"
        stamp = entry.findtext("atom:updated", default="", namespaces=NS)
        try:
            dt = datetime.fromisoformat(stamp)
            if dt.tzinfo is None:
                continue
        except ValueError:
            continue
        out[number] = {"id": number, "fase": phase, "finalidade": purpose,
                       "publicadoEm": dt.astimezone(BRASILIA).isoformat(), "titulo": subject, "url": url}
    latest = sorted(out.values(), key=lambda event: event["publicadoEm"], reverse=True)
    if return_cursor:
        cursor = [entry.findtext("atom:id", default="", namespaces=NS) for entry in entries]
        if any(not item for item in cursor):
            raise ValueError("Feed sem identificadores das entradas")
        return latest, cursor
    return latest


def html_key(value):
    txt = HTMLText()
    txt.feed(value)
    return normalized(" ".join(" ".join(txt.parts).split()))


MONTHS = "janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro".split()
HOUR = r"(\d{1,2})[:h](\d{2})(?::00)?(?![:0-9])"
OFFER_WINDOW = re.compile(
    rf"\bdas {HOUR} as {HOUR}(?: horas)? do dia (\d{{1,2}}) de ([a-z]+) de (\d{{4}})"
    r"[,; ]{1,4}acolhera propostas\b")
OPEN_WINDOW = re.compile(rf"\bperiodo de acolhimento de propostas *: *{HOUR} +a +{HOUR}\b")


def parse_detail(payload, event):
    phase = event["fase"]
    if phase not in ("anuncio", "abertura"):
        return None
    docs = payload.get("conteudo") if isinstance(payload, dict) else None
    if not isinstance(docs, list) or len(docs) != 1 or not isinstance(docs[0], dict):
        raise ValueError("Comunicado não individualizado")
    doc = docs[0]
    if (doc.get("Tipo") != "Comunicado" or type(doc.get("Numero")) not in (int, float)
            or doc["Numero"] != int(event["id"]) or doc.get("Cancelado") is not False
            or doc.get("Revogado") is not False or not isinstance(doc.get("Assunto"), str)
            or not isinstance(doc.get("Texto"), str)):
        raise ValueError("Identidade ou situação do comunicado não verificada")
    subject = html_key(doc["Assunto"])
    if subject != normalized(event["titulo"]) or not re.search(r"\bswap\b", subject):
        raise ValueError("Assunto divergente do feed")
    content = html_key(doc["Texto"])
    published = datetime.fromisoformat(event["publicadoEm"]).astimezone(BRASILIA)
    document_date = datetime.fromisoformat(doc["Data"])
    if document_date.tzinfo is None or document_date.astimezone(BRASILIA).date() != published.date():
        raise ValueError("Data do comunicado divergente do feed")
    matches = (OFFER_WINDOW if phase == "anuncio" else OPEN_WINDOW).findall(content)
    if len(matches) != 1:
        return None
    a, b, c, d, *date = matches[0]
    if phase == "anuncio":
        day, month, year = date
        if month not in MONTHS:
            return None
        dates = int(year), MONTHS.index(month) + 1, int(day)
    else:
        if not re.search(r"\binforma a realizacao, nesta data, do leilao\b", content):
            return None
        dates = published.year, published.month, published.day
    start = datetime(*dates, int(a), int(b), tzinfo=BRASILIA)
    end = datetime(*dates, int(c), int(d), tzinfo=BRASILIA)
    if end <= start or start.date() < published.date():
        return None
    return {"inicio": start.isoformat(), "fim": end.isoformat()}


def enrich_snapshot(snapshot, old, now):
    # Só persiste cache para comunicados ainda retidos; republicação invalida a janela.
    cache = old.get("detalhesConsultados", {})
    next_cache = {}
    calls = 0
    for event in snapshot["eventos"]:
        if event["fase"] not in ("anuncio", "abertura"):
            continue
        number = event["id"]
        identity = [event["publicadoEm"], event["fase"], event["titulo"]]
        before = cache.get(number, {})
        if before.get("identidade") != identity:
            before = {}
        event.pop("janelaPropostas", None)
        if "janela" in before or (
            before.get("tentativa") and now - datetime.fromisoformat(before["tentativa"]) < DETAIL_RETRY
        ):
            next_cache[number] = before
        elif calls < DETAIL_BATCH:
            calls += 1
            record = {"identidade": identity, "tentativa": now.isoformat()}
            try:
                url = DETAIL_JSON + number
                with urlopen(url, timeout=DETAIL_TIMEOUT) as response:
                    if response.geturl() != url or response.headers.get_content_type() != "application/json":
                        raise ValueError("Fonte não retornou o detalhe JSON oficial")
                    blob = response.read(LIMIT + 1)
                    if len(blob) > LIMIT:
                        raise ValueError("Detalhe acima do tamanho permitido")
                record["janela"] = parse_detail(json.loads(blob), event)
            except (OSError, URLError, ValueError, TypeError, KeyError) as exc:
                print(f"Detalhe do comunicado {number} indisponível: {exc}", file=sys.stderr)
            next_cache[number] = record
        elif before:
            next_cache[number] = before
        if window := next_cache.get(number, {}).get("janela"):
            event["janelaPropostas"] = window
    snapshot["detalhesConsultados"] = next_cache


def merge_snapshot(old, live, cursor, now):
    old_cursor = old.get("cursor", [])
    # A fonte é curta. Sem sobreposição, não é possível comprovar cobertura integral.
    gap = bool(old_cursor and not set(old_cursor).intersection(cursor))
    gap_at = now.isoformat() if gap else old.get("janelaNaoConciliadaEm")
    gap_at = gap_at if gap_at and now - datetime.fromisoformat(gap_at) < timedelta(days=7) else None
    events = {event["id"]: event for event in old["eventos"]}
    events.update({event["id"]: event for event in live})
    events = [event for event in events.values()
              if now - timedelta(days=7) <= datetime.fromisoformat(event["publicadoEm"]) <= now]
    events.sort(key=lambda event: event["publicadoEm"], reverse=True)
    return {"schemaVersion": 1, "generatedAt": now.isoformat(), "eventos": events,
            "cursor": cursor, "janelaNaoConciliadaEm": gap_at}


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--fixture")
    mode.add_argument("--snapshot", type=Path)
    parser.add_argument("--recuperar-evidencia", action="append", default=[], metavar="COMUNICADO",
                        help="Fonte oficial por número, somente evidência auxiliar do mês")
    args = parser.parse_args()
    if args.recuperar_evidencia and (not args.snapshot or len(args.recuperar_evidencia) > 4
                                     or any(not re.fullmatch(r"[0-9]{1,7}", n) for n in args.recuperar_evidencia)):
        parser.error("Recuperação requer snapshot e até quatro números de comunicado")
    if args.fixture:
        data = sys.stdin.buffer.read(LIMIT + 1) if args.fixture == "-" else Path(args.fixture).read_bytes()
        print(json.dumps(parse_feed(data), ensure_ascii=False))
        return
    now = datetime.now(timezone.utc)
    def carregar_evidencia(number):
        url = DETAIL_JSON + number
        with urlopen(url, timeout=DETAIL_TIMEOUT) as response:
            if response.geturl() != url or response.headers.get_content_type() != "application/json":
                raise ValueError("Fonte não retornou o detalhe JSON oficial")
            blob = response.read(LIMIT + 1)
            if len(blob) > LIMIT:
                raise ValueError("Detalhe acima do tamanho permitido")
            return json.loads(blob)

    extra = runpy.run_path(str(Path(__file__).with_name("swap-realizado.py")))
    if args.recuperar_evidencia:
        # Recuperação não lê o Atom nem enriquece/republica novos avisos.
        if not args.snapshot.is_file():
            parser.error("Recuperação exige snapshot anterior")
        old = json.loads(args.snapshot.read_text())
        if old.get("schemaVersion") != 1 or not isinstance(old.get("eventos"), list):
            parser.error("Snapshot anterior inválido")
        snapshot = dict(old)
        extra["recuperar"](snapshot, old, now, carregar_evidencia, html_key, list(dict.fromkeys(args.recuperar_evidencia)))
        print(f"Leilões confirmados no mês após recuperação: {len(snapshot['leiloesRealizadosMes'])}")
    else:
        year = now.astimezone(BRASILIA).year
        with urlopen(f"{FEED}?ano={year}", timeout=15) as response:
            if response.headers.get_content_type() not in ("application/atom+xml", "application/xml", "text/xml"):
                raise ValueError("Fonte não retornou um feed Atom")
            live, cursor = parse_feed(response.read(LIMIT + 1), return_cursor=True)
        old = json.loads(args.snapshot.read_text()) if args.snapshot.exists() else {"eventos": []}
        snapshot = merge_snapshot(old, live, cursor, now)
        enrich_snapshot(snapshot, old, now)
        # Evidências adicionais são só para o painel: a coleta/alerta existente continua mesmo quando falham.
        try:
            extra["atualizar"](snapshot, old, now, carregar_evidencia, html_key)
        except (OSError, ValueError, TypeError, KeyError) as exc:
            print(f"Evidência mensal de swap indisponível: {exc}", file=sys.stderr)
    tmp = args.snapshot.with_suffix(".tmp")
    tmp.write_text(json.dumps(snapshot, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(args.snapshot)
    print(f"Comunicados de swap no snapshot: {len(snapshot['eventos'])}")


if __name__ == "__main__":
    main()
