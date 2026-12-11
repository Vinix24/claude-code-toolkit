"""Tests op `toets_tekst`: de pure ingang voor een tekst in het geheugen.

Eigenschappen, geen momentopnames: dezelfde tekst geeft dezelfde uitslag, het bestandspad
en het tekstpad kunnen niet uit elkaar lopen, en een em-dash is altijd een bevinding."""
from __future__ import annotations

import pytest

import slop_lint
from slop_lint import bouw_lagen, laad_config, toets_bestand, toets_tekst

TEKSTEN = {
    ".txt": "Het kan, maar het kost tijd. Dit is sneller, beter, slimmer dan ooit. " + "vulling " * 50,
    ".md": "# Kop met een game-changer\n\nHet **kan**, maar het kost tijd.\n\n> een citaat, maar zonder tic\n\n"
           "```\ncode, maar geen proza\n```\n\nEen [link](https://example.nl) en meer tekst. " + "vulling " * 50,
    ".eml": "Onderwerp: test\n\nHet kan, maar het kost tijd. Revolutionair is het woord. " + "vulling " * 50,
}


@pytest.fixture
def lagen(tmp_path):
    return bouw_lagen(laad_config(tmp_path))


def _sleutel(bevindingen):
    return [(b.regelnr, b.laag, b.naam, b.fragment) for b in bevindingen]


def test_toets_tekst_is_deterministisch(lagen):
    for tekst in TEKSTEN.values():
        assert _sleutel(toets_tekst(tekst, lagen)) == _sleutel(toets_tekst(tekst, lagen))


@pytest.mark.parametrize("suffix", sorted(TEKSTEN))
def test_toets_tekst_en_toets_bestand_geven_dezelfde_bevindingen(tmp_path, lagen, suffix):
    tekst = TEKSTEN[suffix]
    pad = tmp_path / f"tekst{suffix}"
    pad.write_text(tekst, encoding="utf-8")
    uit_bestand, _ = toets_bestand(pad, lagen)
    uit_tekst = toets_tekst(tekst, lagen, markdown=(suffix == ".md"), email=(suffix == ".eml"))
    assert uit_bestand, "de testtekst moet iets vangen, anders bewijst de toets niets"
    assert _sleutel(uit_tekst) == _sleutel(uit_bestand)


def test_markdown_wordt_gestript_alleen_op_verzoek(lagen):
    tekst = TEKSTEN[".md"]
    kaal = toets_tekst(tekst, lagen)
    gestript = toets_tekst(tekst, lagen, markdown=True)
    assert _sleutel(kaal) != _sleutel(gestript)


@pytest.mark.parametrize("tekst", [
    "Dit is een zin — met een streep.",
    "— aan het begin.",
    "Voor — midden — einde. " + "vulling " * 60,
])
def test_em_dash_geeft_altijd_een_bevinding(lagen, tekst):
    assert any(b.naam == "em-dash" for b in toets_tekst(tekst, lagen))


@pytest.mark.parametrize("tekst", [
    "Een korte, schone zin.",
    "Ik bel morgen. Dan weet ik meer.",
    "",
    "   \n  ",
])
def test_schone_tekst_geeft_geen_bevinding(lagen, tekst):
    assert toets_tekst(tekst, lagen) == []


def test_bevinding_uit_een_tekst_heeft_geen_pad(lagen):
    bevinding = toets_tekst("Een zin — met streep.", lagen)[0]
    assert bevinding.pad is None
    assert bevinding.regelnr == 1
