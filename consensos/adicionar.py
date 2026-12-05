#!/usr/bin/env python3
"""Acrescenta consensos ao arquivo consensos/consensos.json do radiorama.

Uso:
    python3 consensos/adicionar.py novos.json

`novos.json` é uma lista de objetos com os campos:
    titulo, sociedade, revista, ano, tipo, categoria, tema, url, resumo
(`adicionado` é opcional; o padrão é a data de hoje).

O script:
- recusa campos desconhecidos (só dados da referência; nada de paciente);
- confere tipo e categoria contra as listas abaixo;
- ignora o que já existe (mesma URL/DOI);
- ordena por categoria, ano (mais recente primeiro) e título;
- atualiza a data de "atualizado" e imprime o que entrou e o que foi ignorado.
"""
import datetime
import json
import re
import sys
import unicodedata
from pathlib import Path

ARQ = Path(__file__).with_name("consensos.json")

CATEGORIAS = [
    "Neurorradiologia",
    "Cabeça e pescoço",
    "Tórax",
    "Cardiovascular",
    "Mama",
    "Fígado e vias biliares",
    "Pâncreas e papila",
    "Esôfago e estômago",
    "Intestino delgado e cólon",
    "Reto e ânus",
    "Peritônio",
    "Rins, adrenais e retroperitônio",
    "Bexiga e vias urinárias",
    "Próstata",
    "Pelve feminina",
    "Assoalho pélvico",
    "Musculoesquelético",
    "Pediatria",
    "Oncologia geral",
    "Contraste e segurança",
]
TIPOS = ["Consenso", "Diretriz", "Recomendações", "Léxico/RADS", "Revisão", "Estudo"]
CAMPOS = {"titulo", "sociedade", "revista", "ano", "tipo", "categoria", "tema", "url", "resumo", "adicionado"}
OBRIGATORIOS = CAMPOS - {"adicionado"}


def chave_url(url: str) -> str:
    u = url.strip().lower()
    u = re.sub(r"^https?://(dx\.)?doi\.org/", "doi:", u)
    return u.rstrip("/")


def slug(texto: str) -> str:
    t = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    t = re.sub(r"[^a-zA-Z0-9]+", "-", t).strip("-").lower()
    return t[:60].rstrip("-")


def validar(item: dict, i: int) -> list:
    erros = []
    extras = set(item) - CAMPOS - {"id"}
    if extras:
        erros.append(f"item {i}: campos não permitidos {sorted(extras)}")
    faltam = [c for c in OBRIGATORIOS if not str(item.get(c, "")).strip()]
    if faltam:
        erros.append(f"item {i}: faltam {faltam}")
    if item.get("categoria") not in CATEGORIAS:
        erros.append(f"item {i}: categoria inválida {item.get('categoria')!r}")
    if item.get("tipo") not in TIPOS:
        erros.append(f"item {i}: tipo inválido {item.get('tipo')!r}")
    if not str(item.get("url", "")).startswith("https://"):
        erros.append(f"item {i}: url deve começar com https://")
    try:
        ano = int(item.get("ano"))
        if not 1990 <= ano <= datetime.date.today().year + 1:
            raise ValueError
    except (TypeError, ValueError):
        erros.append(f"item {i}: ano inválido {item.get('ano')!r}")
    return erros


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    novos = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    if isinstance(novos, dict):
        novos = [novos]
    erros = [e for i, it in enumerate(novos) for e in validar(it, i)]
    if erros:
        print("Nada foi gravado. Corrija:\n- " + "\n- ".join(erros))
        return 1

    base = json.loads(ARQ.read_text(encoding="utf-8")) if ARQ.exists() else {"itens": []}
    existentes = {chave_url(it["url"]) for it in base["itens"]}
    ids = {it["id"] for it in base["itens"]}
    hoje = datetime.date.today().isoformat()
    entrou, ignorou = [], []
    for it in novos:
        k = chave_url(it["url"])
        if k in existentes:
            ignorou.append(it["titulo"])
            continue
        it = {c: it[c] for c in CAMPOS if c in it}
        it["ano"] = int(it["ano"])
        it.setdefault("adicionado", hoje)
        base_id = slug(f"{it['sociedade']} {it['tema']} {it['ano']}") or "consenso"
        novo_id, n = base_id, 2
        while novo_id in ids:
            novo_id, n = f"{base_id}-{n}", n + 1
        it["id"] = novo_id
        ids.add(novo_id)
        existentes.add(k)
        base["itens"].append(it)
        entrou.append(it["titulo"])

    ordem = {c: i for i, c in enumerate(CATEGORIAS)}
    base["itens"].sort(key=lambda x: (ordem[x["categoria"]], -x["ano"], x["titulo"].lower()))
    if entrou:
        base["atualizado"] = hoje
    campos = ["id", "titulo", "sociedade", "revista", "ano", "tipo", "categoria", "tema", "url", "resumo", "adicionado"]
    base["itens"] = [{c: it[c] for c in campos} for it in base["itens"]]
    saida = {"atualizado": base.get("atualizado", hoje), "categorias": CATEGORIAS, "tipos": TIPOS, "itens": base["itens"]}
    ARQ.write_text(json.dumps(saida, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print(f"Entraram {len(entrou)}; já existiam {len(ignorou)}; total {len(base['itens'])}.")
    for t in entrou:
        print("  + " + t)
    for t in ignorou:
        print("  = " + t)
    return 0


if __name__ == "__main__":
    sys.exit(main())
