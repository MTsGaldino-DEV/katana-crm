"""Ponte entre o CRM e o Lead Scraper: um JSON na entrada (stdin), um JSON na saída (stdout).
Importa o código do Lead Scraper (LEAD_SCRAPER_DIR) sem abrir o banco SQLite dele.
Dados vindos da internet são só texto: aqui nada é executado nem interpretado.
"""
import json
import os
import sys
from pathlib import Path

DIR = Path(os.environ.get("LEAD_SCRAPER_DIR", "C:/APPWEB/Lead Scraper"))
sys.path.insert(0, str(DIR))

from app.auditing import analyze_business  # noqa: E402
from app.models import AppSettings, SearchRequest  # noqa: E402
from app.normalization import normalize_url  # noqa: E402
from app.sources import OverpassSource, SourceError, load_locations, load_segments  # noqa: E402

LIMITE_RAIO_KM = 25  # máximo aceito pelo Lead Scraper
LIMITE_LEADS = 100


def _texto(valor, maximo=500):
    return valor.strip()[:maximo] if isinstance(valor, str) and valor.strip() else None


def _chave(valor):
    return " ".join(str(valor).casefold().split())


def opcoes():
    return {"cidades": [local["city"] for local in load_locations()], "segmentos": list(load_segments())}


def buscar(pedido, transport=None):
    cidade, segmento = _texto(pedido.get("cidade"), 100), _texto(pedido.get("segmento"), 100)
    local = next((l for l in load_locations() if _chave(l["city"]) == _chave(cidade or "")), None)
    if not local:
        return {"erro": f"Cidade \"{cidade}\" fora da lista. Cidades disponíveis estão em config/locations.json do Lead Scraper."}
    if segmento not in load_segments():
        return {"erro": f"Segmento \"{segmento}\" não existe em config/segments.json do Lead Scraper."}
    raio = pedido.get("raioKm", 5)
    if not isinstance(raio, (int, float)) or isinstance(raio, bool) or not 0.2 <= raio <= LIMITE_RAIO_KM:
        return {"erro": f"No OpenStreetMap o raio deve ficar entre 0,2 e {LIMITE_RAIO_KM} km."}
    limite = pedido.get("limite", 25)
    if not isinstance(limite, int) or isinstance(limite, bool) or limite < 1:
        return {"erro": "O limite deve ser um número inteiro maior que zero."}
    requisicao = SearchRequest(category=segmento, radius_km=raio, limit=min(limite, LIMITE_LEADS),
                               **{k: v for k, v in local.items() if k != "name"})
    fonte = OverpassSource(AppSettings(ai_enabled=False), transport=transport)
    leads = []
    for negocio in fonte.discover(requisicao):
        endereco = ", ".join(p for p in (negocio.address, negocio.neighborhood, negocio.city) if p)
        leads.append({
            "nome": negocio.name, "telefone": negocio.phone, "endereco": endereco or None, "site": negocio.website,
            "instagram": negocio.instagram, "whatsapp": negocio.whatsapp_url, "osm_url": negocio.source_url,
            "origem": "OpenStreetMap", "capturado_em": negocio.collected_at,
        })
    return {"leads": leads}


def analisar(pedido):
    site = normalize_url(_texto(pedido.get("site"), 2048))
    if not site:
        return {"erro": "O lead não tem um site http ou https para analisar."}
    # O clique do dono no CRM é a autorização para ler este site (site_permission).
    audit = analyze_business({"website": site, "site_permission": True, "name": _texto(pedido.get("nome"), 300)},
                             AppSettings(ai_enabled=False))
    extraido = audit.get("extracted") or {}
    social = extraido.get("socials") or {}
    return {
        "instagram": social.get("instagram"), "whatsapp": extraido.get("whatsapp_url"),
        "telefone": (extraido.get("phones") or [None])[0],
        "resumo": _texto(audit.get("audit_summary"), 500) or "",
        "observacoes": [_texto(f.get("description"), 300) for f in audit.get("findings", []) if _texto(f.get("description"), 300)][:10],
    }


def executar(entrada, transport=None):
    try:
        acao = entrada.get("acao") if isinstance(entrada, dict) else None
        if acao == "opcoes":
            return opcoes()
        if acao == "buscar":
            return buscar(entrada, transport)
        if acao == "analisar":
            return analisar(entrada)
        return {"erro": "Ação desconhecida na ponte com o Lead Scraper."}
    except SourceError as erro:
        return {"erro": str(erro)}
    except Exception as erro:  # a ponte sempre responde um JSON
        return {"erro": f"Falha na ponte com o Lead Scraper ({type(erro).__name__}): {str(erro)[:300]}"}


def main():
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        entrada = json.loads(sys.stdin.read())
    except ValueError:
        entrada = None
    sys.stdout.write(json.dumps(executar(entrada), ensure_ascii=False))


if __name__ == "__main__":
    main()
