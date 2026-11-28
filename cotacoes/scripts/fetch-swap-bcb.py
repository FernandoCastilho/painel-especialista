"""Coleta comunicados oficiais de swap cambial. Não confunde resultado com anúncio."""

import argparse
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.request import urlopen
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

FEED = "https://www.bcb.gov.br/api/feed/app/demaisnormativos/atosecomunicados"
DETAIL = "https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Comunicado&numero="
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
    args = parser.parse_args()
    if args.fixture:
        data = sys.stdin.buffer.read(LIMIT + 1) if args.fixture == "-" else Path(args.fixture).read_bytes()
        print(json.dumps(parse_feed(data), ensure_ascii=False))
        return
    now = datetime.now(timezone.utc)
    year = now.astimezone(BRASILIA).year
    with urlopen(f"{FEED}?ano={year}", timeout=15) as response:
        if response.headers.get_content_type() not in ("application/atom+xml", "application/xml", "text/xml"):
            raise ValueError("Fonte não retornou um feed Atom")
        live, cursor = parse_feed(response.read(LIMIT + 1), return_cursor=True)
    old = json.loads(args.snapshot.read_text()) if args.snapshot.exists() else {"eventos": []}
    snapshot = merge_snapshot(old, live, cursor, now)
    tmp = args.snapshot.with_suffix(".tmp")
    tmp.write_text(json.dumps(snapshot, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(args.snapshot)
    print(f"Comunicados de swap no snapshot: {len(snapshot['eventos'])}")


if __name__ == "__main__":
    main()
