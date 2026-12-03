"""Evidência somente para exibição mensal; não muda a lista de comunicados."""
from datetime import datetime, timedelta
import re
from zoneinfo import ZoneInfo

BR = ZoneInfo("America/Sao_Paulo")


def extrair(doc, evento, html_key, agora):
    norma = doc.get("conteudo", []) if isinstance(doc, dict) else []
    if not isinstance(norma, list) or len(norma) != 1 or not isinstance(norma[0], dict):
        return []
    n = norma[0]
    if (n.get("Tipo") != "Comunicado" or n.get("Numero") != int(evento["id"])
            or n.get("Cancelado") is not False or n.get("Revogado") is not False
            or not isinstance(n.get("Texto"), str)):
        return []
    try:
        carimbo = datetime.fromisoformat(n["Data"])
        if carimbo.tzinfo is None or carimbo > agora:
            return []
    except (ValueError, TypeError, KeyError):
        return []
    dia = carimbo.astimezone(BR).date().isoformat()
    texto = html_key(n["Texto"])
    fase = evento["fase"]
    if fase == "abertura" and re.search(r"\binforma a realizacao, nesta data, do leilao\b", texto):
        ids = re.findall(r"\baviso de abertura do leilao de swap cambial (\d{1,4}/\d{4})\b", texto)
        return [{"leilao": ids[0], "dia": dia}] if len(ids) == 1 else []
    if fase == "resultado":
        resultado = []
        partes = re.split(r"\bresultado do leilao de swap (\d{1,4}/\d{4})\b", texto)
        for codigo, trecho in zip(partes[1::2], partes[2::2]):
            aceitas = re.search(r"\b(?:foram aceitas|foi aceita) ([\d.]+) propostas?\b", trecho)
            if aceitas and int(aceitas[1].replace(".", "")) > 0:
                resultado.append({"leilao": codigo, "dia": dia})
        return resultado
    if fase == "atualizacao":
        # Uma retificação pode remover propostas aceitas sem usar a palavra cancelamento.
        # Não reinterpretamos resultado retificado: bloqueamos só os números identificados.
        assunto = html_key(n["Assunto"]) if isinstance(n.get("Assunto"), str) else ""
        corpus = assunto + " " + texto
        if re.search(r"\b(?:swap|leilao)\b", corpus):
            padrao = (r"\bleil(?:ao|oes)(?: de swap(?: cambial)?(?: tradicional)?)?"
                      r"(?: (?:n|no|nº|numero|numeros)\.?)? *[:º°.-]? *(\d{1,4}/\d{4})\b")
            ids = set(re.findall(padrao, corpus))
            # Também cobre listas explícitas, ex.: "leilões 371/2026 e 372/2026".
            for lista in re.findall(padrao + r"((?: *,? *(?:e|,) *\d{1,4}/\d{4})+)", corpus):
                ids.update(re.findall(r"\d{1,4}/\d{4}", " ".join(lista)))
            return [{"leilao": numero, "dia": dia} for numero in sorted(ids)]
    return []


def atualizar(snapshot, anterior, agora, carregar, html_key):
    dia = agora.astimezone(BR).date().isoformat()
    mes = dia[:7]
    estado = {k: v for k, v in anterior.get("evidenciasLeiloesMes", {}).items() if v["mes"] == mes}
    atos = {e["id"]: e for e in snapshot["eventos"] if e["fase"] in ("abertura", "resultado", "atualizacao")}
    chamadas = 0
    for id_, e in atos.items():
        velho = estado.get(id_, {})
        if (velho.get("publicadoEm") == e["publicadoEm"]
                and agora - datetime.fromisoformat(velho["consulta"]) < timedelta(hours=6 if velho.get("itens") else 1)):
            continue
        if chamadas >= 4:
            break
        chamadas += 1
        try:
            itens = extrair(carregar(id_), e, html_key, agora)
        except (OSError, ValueError, TypeError, KeyError):
            continue
        estado[id_] = {"mes": mes, "fase": e["fase"], "publicadoEm": e["publicadoEm"], "consulta": agora.isoformat(), "itens": itens}
    abertura, resultados, bloqueados = {}, {}, set()
    for id_, e in estado.items():
        for item in e["itens"]:
            codigo, data = item["leilao"], item["dia"]
            if e["fase"] == "atualizacao":
                bloqueados.add(codigo)
            elif e["fase"] == "abertura" and data[:7] == mes and data <= dia:
                abertura[codigo] = (data, id_)
            elif e["fase"] == "resultado":
                resultados[codigo] = (data, id_)
    snapshot["evidenciasLeiloesMes"] = estado
    snapshot["leiloesRealizadosMes"] = sorted([
        {"leilao": codigo, "dataLeilao": data, "comunicadoAbertura": abre, "comunicadoResultado": resultados[codigo][1]}
        for codigo, (data, abre) in abertura.items()
        if codigo in resultados and codigo not in bloqueados and resultados[codigo][0] >= data
    ], key=lambda item: (item["dataLeilao"], item["leilao"]), reverse=True)


def identificar_recuperacao(doc, id_, html_key, agora):
    """A busca por ID é só para recuperar evidência oficial omitida pelo Atom."""
    registros = doc.get("conteudo") if isinstance(doc, dict) else None
    if not isinstance(registros, list) or len(registros) != 1 or not isinstance(registros[0], dict):
        return None
    n = registros[0]
    if not isinstance(n.get("Assunto"), str) or not isinstance(n.get("Data"), str):
        return None
    assunto = html_key(n["Assunto"])
    if not re.search(r"\bswap\b", assunto):
        return None
    if re.search(r"\b(?:retifica|retificacao|altera|cancelamento)\b", assunto):
        fase = "atualizacao"
    elif re.search(r"\bresultado\b", assunto):
        fase = "resultado"
    elif re.search(r"\b(?:realizacao|abertura) de leil", assunto):
        fase = "abertura"
    else:
        return None
    evento = {"id": id_, "fase": fase, "publicadoEm": n["Data"]}
    itens = extrair(doc, evento, html_key, agora)
    if not itens:
        return None
    mes_atual = agora.astimezone(BR).date().isoformat()[:7]
    return evento if any(x["dia"][:7] == mes_atual for x in itens) else None


def recuperar(snapshot, anterior, agora, carregar, html_key, numeros):
    """IDs explícitos e limitados não alteram eventos, cursor ou notificações."""
    cache = {}
    extra = []
    for id_ in numeros:
        doc = carregar(id_)
        evento = identificar_recuperacao(doc, id_, html_key, agora)
        if not evento:
            raise ValueError(f"Comunicado {id_} não confirma evidência do mês.")
        cache[id_] = doc
        extra.append(evento)
    trabalho = {**snapshot, "eventos": extra}
    atualizar(trabalho, anterior, agora, cache.__getitem__, html_key)
    ligados = trabalho["leiloesRealizadosMes"]
    pares = {e[campo] for e in ligados for campo in ("comunicadoAbertura", "comunicadoResultado")}
    if any(e["fase"] != "atualizacao" and e["id"] not in pares for e in extra):
        raise ValueError("Recuperação exige abertura e resultado do mesmo leilão.")
    for campo in ("evidenciasLeiloesMes", "leiloesRealizadosMes"):
        snapshot[campo] = trabalho[campo]
