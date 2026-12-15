"""Testes da ponte com o Lead Scraper. Rode com o Python do ambiente dele:
& "C:/APPWEB/Lead Scraper/.venv/Scripts/python.exe" -m pytest crm/tests/test_bridge.py -p no:cacheprovider
"""
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import lead_scraper_bridge as ponte  # noqa: E402


def test_buscar_converte_resultado():
    no = {"type": "node", "id": 42, "lat": -18.85, "lon": -41.95, "tags": {
        "name": "Barbearia do Zé", "hairdresser": "barber", "phone": "(33) 98839-8451", "website": "barbeariadoze.com.br",
        "addr:street": "Rua A", "addr:housenumber": "10", "contact:instagram": "barbeariadoze",
    }}
    transporte = httpx.MockTransport(lambda _: httpx.Response(200, json={"elements": [no]}))
    saida = ponte.executar({"acao": "buscar", "segmento": "Barbearias", "cidade": "Governador Valadares", "raioKm": 5, "limite": 5}, transport=transporte)
    assert "erro" not in saida
    [lead] = saida["leads"]
    assert lead["nome"] == "Barbearia do Zé"
    assert lead["telefone"] == "+5533988398451"
    assert lead["osm_url"] == "https://www.openstreetmap.org/node/42"
    assert lead["origem"] == "OpenStreetMap"
    assert lead["instagram"] == "https://instagram.com/barbeariadoze"
    assert lead["endereco"].startswith("Rua A, 10")
    assert lead["capturado_em"]


def test_cidade_desconhecida_explica():
    saida = ponte.executar({"acao": "buscar", "segmento": "Barbearias", "cidade": "Cidade Que Não Existe", "raioKm": 5, "limite": 5})
    assert "config/locations.json" in saida["erro"]


def test_opcoes_lista_cidades_e_segmentos():
    saida = ponte.executar({"acao": "opcoes"})
    assert "Governador Valadares" in saida["cidades"]
    assert "Barbearias" in saida["segmentos"]


def test_acao_invalida_vira_erro():
    assert "erro" in ponte.executar({"acao": "x"})
    assert "erro" in ponte.executar({"acao": "analisar", "site": "ftp://exemplo.com", "nome": "A"})
