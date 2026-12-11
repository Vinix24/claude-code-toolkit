"""Fix-forward op de review van PR #24: regeleinden, strikte modus, docx, rapport, offline."""
from __future__ import annotations

import ast
import sys
from pathlib import Path

import pytest

import slop_lint as sl
from conftest import PAKKET

EM = "Een zin — met streep."
BRONNEN = {
    ".txt": "Eerste regel, maar kort.\nTweede regel — met streep.\nDerde regel is revolutionair.",
    ".md": "# Kop\n\nHet **kan**, maar het kost tijd.\n\n> een citaat\n\nEen zin — met streep.",
    ".eml": "From: iemand\nSubject: test\n\nEen zin — met streep.\nHet kan, maar het kost tijd.",
}
NIEUWE_REGEL = {"lf": "\n", "crlf": "\r\n", "cr": "\r"}


def _sleutel(bevindingen):
    return [(b.regelnr, b.laag, b.naam, b.fragment) for b in bevindingen]


@pytest.fixture
def lagen(tmp_path):
    return sl.bouw_lagen(sl.laad_config(tmp_path))


@pytest.mark.parametrize("stijl", sorted(NIEUWE_REGEL))
@pytest.mark.parametrize("suffix", sorted(BRONNEN))
def test_geheugen_en_bestand_geven_dezelfde_bevindingen_voor_elke_regeleinde(tmp_path, lagen, suffix, stijl):
    tekst = BRONNEN[suffix].replace("\n", NIEUWE_REGEL[stijl])
    pad = tmp_path / f"tekst{suffix}"
    pad.write_bytes(tekst.encode("utf-8"))
    uit_bestand, _ = sl.toets_bestand(pad, lagen)
    uit_geheugen = sl.toets_tekst(tekst, lagen, markdown=suffix == ".md", email=suffix == ".eml")
    assert any(b.naam == "em-dash" for b in uit_bestand)
    assert _sleutel(uit_geheugen) == _sleutel(uit_bestand)


def test_strikt_vangt_em_dash_ondanks_negeer_marker(lagen):
    assert sl.toets_tekst(EM + " slop-negeer: citaat", lagen) == []
    assert any(b.naam == "em-dash" for b in sl.toets_tekst(EM + " slop-negeer: citaat", strikt=True))


def test_strikt_vangt_em_dash_met_marker_op_de_volgende_regel():
    tekst = EM + "\nslop-negeer: citaat"
    assert any(b.naam == "em-dash" for b in sl.toets_tekst(tekst, strikt=True))


def test_strikt_negeert_gebruikers_en_projectconfig_ongeacht_cwd_en_home(tmp_path, monkeypatch):
    project = tmp_path / "project"
    (project / ".claude").mkdir(parents=True)
    (project / ".claude" / "slop-lint.json").write_text('{"disable": ["em-dash"]}', encoding="utf-8")
    home = Path.home()
    (home / ".claude").mkdir(parents=True, exist_ok=True)
    (home / ".claude" / "slop-lint.json").write_text('{"disable": ["em-dash"]}', encoding="utf-8")
    monkeypatch.chdir(project)
    assert sl.toets_tekst(EM, sl.bouw_lagen(sl.laad_config(Path.cwd()))) == []
    assert any(b.naam == "em-dash" for b in sl.toets_tekst(EM, strikt=True))


def test_strikt_weigert_eigen_lagen():
    with pytest.raises(ValueError, match="strikt"):
        sl.toets_tekst(EM, {"eigen": {}}, strikt=True)


@pytest.fixture
def zonder_docx_parser(monkeypatch):
    monkeypatch.setitem(sys.modules, "docx", None)


def test_docx_zonder_parser_faalt_luid(tmp_path, zonder_docx_parser):
    pad = tmp_path / "brief.docx"
    pad.write_bytes(b"PK\x03\x04")
    with pytest.raises(sl.DocxParserOntbreekt, match=r"slop-lint\[docx\]"):
        sl.lees_tekst(pad)


def test_cli_geeft_exitcode_2_en_een_melding_bij_docx_zonder_parser(tmp_path, zonder_docx_parser, capsys):
    pad = tmp_path / "brief.docx"
    pad.write_bytes(b"PK\x03\x04")
    assert sl.main([str(pad)]) == 2
    assert "slop-lint[docx]" in capsys.readouterr().err


def test_rapport_werkt_met_padloze_bevindingen(lagen):
    res = sl.Uitslag(bevindingen=sl.toets_tekst(EM, lagen), woorden=5, bestanden=1)
    tekst = sl.rapport(res, lagen, regels=True)
    assert "em-dash" in tekst


def test_readme_documenteert_de_offline_selectie_en_de_strikte_vorm():
    readme = (PAKKET / "README.md").read_text(encoding="utf-8")
    assert "-m 'not installatie'" in readme
    assert "strikt=True" in readme


def test_installatietests_zetten_op_elke_subprocess_aanroep_een_timeout():
    boom = ast.parse((PAKKET / "tests" / "test_installatie.py").read_text(encoding="utf-8"))
    aanroepen = [n for n in ast.walk(boom) if isinstance(n, ast.Call)
                 and isinstance(n.func, ast.Attribute) and n.func.attr == "run"
                 and getattr(n.func.value, "id", "") == "subprocess"]
    assert aanroepen
    assert all(any(k.arg == "timeout" for k in a.keywords) for a in aanroepen)


@pytest.mark.parametrize("vlaggen", [{"markdown": True}, {"email": True}, {"markdown": True, "email": True}])
@pytest.mark.parametrize("tekst", ["", "Een gewone zin.", "`—`", "> —"])
def test_strikt_weigert_markdown_en_email_filters(tekst, vlaggen):
    with pytest.raises(ValueError):
        sl.toets_tekst(tekst, strikt=True, **vlaggen)


@pytest.mark.parametrize("tekst", ["`—`", "> —"])
def test_strikt_zonder_filters_vindt_de_em_dash_in_de_ruwe_tekst(tekst):
    assert any(b.naam for b in sl.toets_tekst(tekst, strikt=True))


def test_zonder_strikt_werken_markdown_en_email_ongewijzigd():
    assert sl.toets_tekst("`—`", markdown=True) == []
    assert sl.toets_tekst("> —", email=True) == []
