"""Tests voor de regels van de slop-linter.

Elke test moet kunnen falen op GEDRAG, niet op een ontbrekend symbool: elk
patroon krijgt daarom een zin die hem hoort te vangen EN een zin die er dicht
tegenaan ligt en hem NIET mag vangen. Een detector die alles vangt is even
waardeloos als een die niets vangt.

Draaien:  python3 -m pytest -q   (vanuit slop-lint/)
"""

from __future__ import annotations

import re
import zipfile

import pytest

import slop_lint as sl
from conftest import VULLING, draai_cli


def treffers(tekst: str, laag: str | None = None) -> list[str]:
    """Namen van de patronen die op deze tekst aanslaan."""
    lagen = {laag: sl.LAGEN[laag]} if laag else sl.LAGEN
    uit = []
    for _, patronen in lagen.items():
        for naam, patroon in patronen.items():
            if re.search(patroon, tekst, re.I):
                uit.append(naam)
    return uit


# ---------------------------------------------------------------------------
# Laag 2 -- structuur, waar het volume zit
# ---------------------------------------------------------------------------

def test_komma_en_wordt_gevangen():
    assert "komma-en" in treffers("Ik heb het nagekeken, en het klopt deels.")


def test_en_zonder_komma_is_schoon():
    assert "komma-en" not in treffers("Ik heb het nagekeken en het klopt deels.")


def test_komma_dan_wordt_gevangen():
    assert "komma-dan" in treffers("Werkt het niet, dan bel je mij.", "structuur")


def namen(tekst: str) -> list[str]:
    """Namen van de bevindingen van `toets_tekst` met de standaardlagen, dus
    inclusief de nafilters (opsomming, zinskomma's) die `treffers` overslaat."""
    return [b.naam for b in sl.toets_tekst(tekst)]


# ---------------------------------------------------------------------------
# Verbindingswoorden: een komma voor maar, want of dus is gewoon Nederlands
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("naam", ["komma-maar", "komma-want", "komma-dus"])
def test_komma_voor_maar_want_dus_is_geen_regel_meer(naam):
    assert all(naam not in patronen for patronen in sl.LAGEN.values())


@pytest.mark.parametrize("zin", [
    "Ik bouwde het zelf, want niemand anders deed het.",
    "De meting klopt, maar de steekproef is klein.",
    "Het draaide drie weken, dus ik weet hoe het zich gedraagt.",
    "Ik heb het niet getest, maar de leverancier noemt het in zijn documentatie.",
    "Er was geen tijd voor een tweede run, maar de eerste gaf al genoeg.",
])
def test_gewone_zin_met_verbindingswoord_levert_niets(zin):
    assert namen(zin) == []


# ---------------------------------------------------------------------------
# Kommaketen: drie of meer komma's in een zin die geen opsomming is
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("zin", [
    "Ik heb het nagekeken, en het klopt deels, maar er zit een aanname in, "
    "waardoor het bedrag kan verschuiven.",
    "Ik stopte, want het liep vast, maar de log was leeg, dus ik begon opnieuw.",
    "Ik heb het nagekeken, en het klopt, en dat is fijn, en dus stop ik.",
    "Het werkte, de tests waren groen, de klant was blij, ik ging naar huis.",
])
def test_kommaketen_wordt_gevangen(zin):
    assert namen(zin).count("kommaketen") == 1


@pytest.mark.parametrize("zin", [
    "Ik gebruik voorbeelden, cijfers, tabellen en bewijs.",
    "Een goede blog heeft voorbeelden, cijfers, tabellen, grafieken en bewijs.",
    "Het overzicht toont hoeveel dispatches verwerkt, hoeveel afgewezen, "
    "welke gates getriggerd, en wat de kosten waren.",
    "Een losse prompt kan niet bij je CRM, je boekhouding, je planning of je inbox.",
    "Elke actie laat een spoor achter: wat is gevraagd, welk model heeft het "
    "opgepakt, wat kwam eruit, wie keek ernaar.",
    "Bij mij geldt een vaste volgorde: tests groen, dan committen, dan pushen, "
    "en pas daarna de rest.",
    "Vergelijk het met een freelancer die elke ochtend binnenkomt, niet weet wat "
    "het bedrijf doet, geen toegang heeft tot de systemen, en alles weer vergeet.",
    "Ik koos een model (Claude, ChatGPT, Gemini of Mistral) en begon.",
])
def test_opsomming_is_geen_kommaketen(zin):
    assert "kommaketen" not in namen(zin)


def test_decimale_komma_telt_niet():
    assert "kommaketen" not in namen("De lat staat op 12,7, de mediaan op 9,4 en de p25 op 6,1.")


def test_zin_met_drie_kommas_over_drie_zinnen_is_geen_keten():
    assert "kommaketen" not in namen("Ik kwam, zag het. Hij bleef, wachtte. Zij ging, en klaar.")


def test_kommaketen_over_een_afgebroken_regel_krijgt_het_regelnummer_van_de_zin():
    tekst = ("Eerste alinea.\n\nIk stopte, want het liep vast,\n"
             "maar de log was leeg, dus ik begon opnieuw.\n")
    assert [(b.naam, b.regelnr) for b in sl.toets_tekst(tekst)] == [("kommaketen", 3)]


def test_lijstpunten_worden_geen_zin():
    tekst = "- snel, goedkoop\n- groot, zwaar\n- licht, duur\n- oud, nieuw\n"
    assert "kommaketen" not in namen(tekst)


def test_kommaketen_respecteert_de_negeer_marker():
    zin = "Ik stopte, want het liep vast, maar de log was leeg, dus ik begon opnieuw."
    assert namen(zin + " slop-negeer: citaat") == []


# ---------------------------------------------------------------------------
# De opsommings-uitzondering uit anti-ai-tics.md
# ---------------------------------------------------------------------------

def test_opsomming_van_gelijkwaardige_elementen_telt_niet():
    zin = ("hoeveel dispatches verwerkt, hoeveel afgewezen, "
           "welke gates getriggerd, en wat de kosten waren")
    assert sl._is_opsomming(zin)


def test_twee_bijzinnen_zijn_geen_opsomming():
    assert not sl._is_opsomming("Ik heb het nagekeken, en het klopt deels.")


def test_opsomming_wordt_niet_als_bevinding_geteld(tmp_path):
    pad = tmp_path / "a.md"
    pad.write_text(
        "Het overzicht toont hoeveel dispatches verwerkt, hoeveel afgewezen, "
        "welke gates getriggerd, en wat de kosten waren. " + VULLING,
        encoding="utf-8")
    bev, _ = sl.toets_bestand(pad, {"structuur": sl.STRUCTUUR})
    assert [b.naam for b in bev if b.naam == "komma-en"] == []


# ---------------------------------------------------------------------------
# Laag 3 -- frames, inclusief de drie die de tweede beoordeling vond
# ---------------------------------------------------------------------------

def test_drieslag_met_komma():
    assert "drieslag" in treffers("Dat werkt. Sneller, beter, slimmer. Klaar.")


def test_drieslag_midden_in_een_zin():
    """De oude lookbehind eiste dat de drieslag een zin begon en miste daardoor
    precies het voorbeeld uit de eigen schrijfregels."""
    assert "drieslag" in treffers("De aanpak is sneller, beter, slimmer.")


def test_twee_elementen_is_geen_drieslag():
    assert "drieslag" not in treffers("De aanpak is sneller, beter.")


def test_drieslag_met_en():
    assert "drieslag-met-en" in treffers("Maar de calculator weegt, kiest en tekent.")


def test_gewone_opsomming_van_twee_is_geen_drieslag():
    assert "drieslag-met-en" not in treffers("De calculator weegt en tekent.")


def test_niet_omdat_los_over_twee_zinnen():
    assert "niet-omdat-los" in treffers("Het lukte niet. Niet omdat de AI het niet kan.")


def test_engelse_not_just_variant():
    assert "not-just-X" in treffers("This isn't just clean architecture.")


def test_gewone_engelse_ontkenning_is_schoon():
    assert "not-just-X" not in treffers("This isn't clean architecture.")


def test_niet_x_maar_y():
    assert "niet-X-maar-Y" in treffers("Het is niet de techniek maar de governance.")


@pytest.mark.parametrize("zin,naam", [
    ("Het is niet de tool, maar de werkwijze.", "niet-X-maar-Y"),
    ("Het gaat niet om snelheid, maar om controle.", "niet-X-maar-Y"),
    ("De winst zit niet in het model, maar in de afspraken.", "niet-X-maar-Y"),
    ("Het draait niet om de prompt maar om de context.", "niet-X-maar-Y"),
    ("Dit is geen bug maar een keuze.", "geen-X-maar-Y"),
    ("Het wordt geen project, maar een vaste afspraak.", "geen-X-maar-Y"),
])
def test_corrigerend_frame_wordt_gevangen(zin, naam):
    assert naam in namen(zin)


@pytest.mark.parametrize("zin,naam", [
    ("Niet de techniek, maar de mensen.", "niet-X-maar-Y"),
    ("Het werkt. Niet de techniek maar de mensen.", "niet-X-maar-Y"),
    ("Wat ik zoek: niet een dashboard, maar een rapport in je inbox.", "niet-X-maar-Y"),
    ("- Niet als losse app, maar als deel van je werk.", "niet-X-maar-Y"),
    ("Geen theorie, maar een aanpak die je deze week kunt starten.", "geen-X-maar-Y"),
])
def test_corrigerend_frame_zonder_werkwoord_aan_het_begin_van_de_zin(zin, naam):
    assert naam in namen(zin)


@pytest.mark.parametrize("zin,eigen_regel", [
    ("Niet omdat het moet, maar omdat het werkt.", "niet-omdat-maar"),
    ("Het is niet alleen snel, maar ook goedkoop.", "niet-alleen-maar-ook"),
])
def test_frame_met_eigen_regel_telt_niet_dubbel(zin, eigen_regel):
    gevonden = namen(zin)
    assert eigen_regel in gevonden
    assert "niet-X-maar-Y" not in gevonden


@pytest.mark.parametrize("zin", [
    "Ik heb het niet getest, maar de leverancier noemt het in zijn documentatie.",
    "Er was geen tijd voor een tweede run, maar de eerste gaf al genoeg.",
    "Het is nog niet af, maar we leveren het toch.",
    "Ik heb geen bezwaar, maar wel een vraag.",
    "Niet iedereen doet dat, maar ik wel.",
])
def test_gewone_tegenstelling_is_geen_corrigerend_frame(zin):
    gevonden = namen(zin)
    assert "niet-X-maar-Y" not in gevonden
    assert "geen-X-maar-Y" not in gevonden


# ---------------------------------------------------------------------------
# Laag 1 -- woordenlijst
# ---------------------------------------------------------------------------

def test_buzzword_en_em_dash():
    gevonden = treffers("Een revolutionair systeem — echt waar.")
    assert "buzzword" in gevonden
    assert "em-dash" in gevonden


@pytest.mark.parametrize("zin", [
    "De snelheid van Sonnet is echt.",
    "De besparing is ook echt, alleen klein.",
    "Het risico is reëel.",
    "The speed gain is real.",
])
def test_is_echt_als_vertaling_van_is_real(zin):
    assert "is-echt-calque" in treffers(zin, "lexicaal")


@pytest.mark.parametrize("zin", [
    "Sonnet 5.5 is echt goed in zelfstandig werken.",
    "Is dit echt nodig voor een offerte van twee pagina's?",
    "This is a real problem for small teams.",
])
def test_echt_als_versterker_is_schoon(zin):
    assert "is-echt-calque" not in treffers(zin, "lexicaal")


def test_schone_zin_levert_niets():
    assert treffers("De migratie draaide in veertien seconden.") == []


# ---------------------------------------------------------------------------
# De negeer-marker
# ---------------------------------------------------------------------------

def test_negeer_marker_onderdrukt_de_treffer(tmp_path):
    pad = tmp_path / "b.md"
    pad.write_text(
        "Een revolutionair systeem. slop-negeer: citaat uit de brochure\n" + VULLING,
        encoding="utf-8")
    bev, _ = sl.toets_bestand(pad, {"lexicaal": sl.LEXICAAL})
    assert [b.naam for b in bev if b.naam == "buzzword"] == []


def test_zonder_marker_wordt_hij_wel_gevangen(tmp_path):
    pad = tmp_path / "c.md"
    pad.write_text("Een revolutionair systeem.\n" + VULLING, encoding="utf-8")
    bev, _ = sl.toets_bestand(pad, {"lexicaal": sl.LEXICAAL})
    assert any(b.naam == "buzzword" for b in bev)


# ---------------------------------------------------------------------------
# De dragers: markdown, e-mail, docx
# ---------------------------------------------------------------------------

def test_codeblok_telt_niet_mee():
    tekst = sl._strip_markdown("```\nrevolutionair\n```\nGewone zin.")
    assert "revolutionair" not in tekst


def test_frontmatter_telt_niet_mee():
    tekst = sl._strip_markdown('---\ntitel: "revolutionair"\n---\nGewone zin.')
    assert "revolutionair" not in tekst


def test_geciteerde_mail_telt_niet_mee():
    raw = ("From: iemand\nSubject: test\n\n"
           "Mijn eigen zin.\n"
           "> Een revolutionair idee van de ander.\n")
    eigen = sl._strip_email(raw)
    assert "Mijn eigen zin." in eigen
    assert "revolutionair" not in eigen


def test_reply_keten_wordt_afgekapt():
    raw = ("From: ik\nSubject: x\n\n"
           "Mijn eigen zin.\n\n"
           "Op 1 januari schreef iemand:\n"
           "Een revolutionair idee van de ander.\n")
    eigen = sl._strip_email(raw)
    assert "Mijn eigen zin." in eigen
    assert "revolutionair" not in eigen


def test_onleesbare_docx_geeft_lege_tekst_geen_crash(tmp_path):
    """Twee soorten kapot, allebei echt voorgekomen in het corpus."""
    pytest.importorskip("docx")
    geen_zip = tmp_path / "geenzip.docx"
    geen_zip.write_bytes(b"dit is geen zip")
    assert sl._lees_docx(geen_zip) == ""

    # Een geldige zip met onleesbare XML erin: lxml.etree.XMLSyntaxError.
    zf = zipfile
    stukke_xml = tmp_path / "stuk.docx"
    with zf.ZipFile(stukke_xml, "w") as z:
        z.writestr("[Content_Types].xml", "<Types<<>")
        z.writestr("word/document.xml", "<w:document")
    assert sl._lees_docx(stukke_xml) == ""


# ---------------------------------------------------------------------------
# Eigenschappen die geldig blijven als de lijsten groeien
# ---------------------------------------------------------------------------

def test_elk_patroon_compileert():
    for laag, patronen in sl.LAGEN.items():
        for naam, patroon in patronen.items():
            re.compile(patroon)  # faalt luid bij een kapotte regex


def test_patroonnamen_zijn_uniek_over_de_lagen():
    namen = [n for p in sl.LAGEN.values() for n in p]
    assert len(namen) == len(set(namen))


def test_elke_extensie_heeft_een_lezer(tmp_path):
    for ext in sl.EXTENSIES:
        pad = tmp_path / f"x{ext}"
        pad.write_bytes(b"") if ext == ".docx" else pad.write_text("tekst", encoding="utf-8")
        try:
            sl.lees_tekst(pad)  # mag niet crashen
        except sl.DocxParserOntbreekt:
            assert ext == ".docx"  # een ontbrekende parser is een luide, benoemde fout


def test_vendor_mappen_worden_overgeslagen(tmp_path):
    (tmp_path / "node_modules").mkdir()
    (tmp_path / "node_modules" / "r.md").write_text("revolutionair", encoding="utf-8")
    (tmp_path / "eigen.md").write_text("gewone tekst", encoding="utf-8")
    gevonden = sl.verzamel([tmp_path])
    assert [p.name for p in gevonden] == ["eigen.md"]


# ---------------------------------------------------------------------------
# De drempel als ratchet
# ---------------------------------------------------------------------------

def test_zonder_drempel_faalt_elke_treffer(tmp_path):
    p = tmp_path / "a.md"
    p.write_text("Ik heb het nagekeken, en het klopt. " + VULLING, encoding="utf-8")
    assert draai_cli([str(p)], tmp_path).returncode == 1


def test_met_ruime_drempel_slaagt_dezelfde_tekst(tmp_path):
    p = tmp_path / "b.md"
    p.write_text("Ik heb het nagekeken, en het klopt. " + VULLING, encoding="utf-8")
    r = draai_cli(["--max-dichtheid", "99", str(p)], tmp_path)
    assert r.returncode == 0
    assert "GROEN" in r.stdout


def test_drempel_kan_wel_degelijk_falen(tmp_path):
    """Een lat die nooit rood wordt bewaakt niets."""
    p = tmp_path / "c.md"
    p.write_text("Ik heb het nagekeken, en het klopt, en dat is fijn, en dus stop ik. "
                 + " ".join(["vulling"] * 40), encoding="utf-8")
    r = draai_cli(["--max-dichtheid", "1", str(p)], tmp_path)
    assert r.returncode == 1
    assert "ROOD" in r.stdout


def test_kommaketen_is_geen_opsomming(tmp_path):
    """De guard excuseerde ooit een keten van bijzinnen als lijst. Het
    onderscheid is dat de delen van een keten met 'en' beginnen."""
    keten = "Ik heb het nagekeken, en het klopt, en dat is fijn, en dus stop ik."
    assert not sl._is_opsomming(keten)


def test_echte_opsomming_blijft_uitgezonderd():
    lijst = ("hoeveel dispatches verwerkt, hoeveel afgewezen, "
             "welke gates getriggerd, en wat de kosten waren")
    assert sl._is_opsomming(lijst)


# ---------------------------------------------------------------------------
# Inline code mag geen treffers maken die er in de tekst niet staan
# ---------------------------------------------------------------------------

def test_opsomming_van_inline_code_is_geen_komma_en(tmp_path):
    """Gevonden doordat de linter zijn eigen skilltekst las: inline code werd een
    spatie en liet een losse komma voor 'en' achter."""
    pad = tmp_path / "a.md"
    pad.write_text("Lees de woordenboeken `LEXICAAL`, `STRUCTUUR` en `FRAMES` door. "
                   + VULLING, encoding="utf-8")
    bev, _ = sl.toets_bestand(pad, sl.LAGEN)
    assert [b.naam for b in bev] == []


def test_drie_codenamen_zijn_geen_drieslag(tmp_path):
    pad = tmp_path / "b.md"
    pad.write_text("De sleutels zijn `include`, `exclude`, `disable`. " + VULLING, encoding="utf-8")
    bev, _ = sl.toets_bestand(pad, sl.LAGEN)
    assert "drieslag" not in [b.naam for b in bev]


def test_echte_komma_en_naast_inline_code_blijft_gevangen(tmp_path):
    pad = tmp_path / "c.md"
    pad.write_text("Ik draaide `pytest`, en het was groen. " + VULLING, encoding="utf-8")
    bev, _ = sl.toets_bestand(pad, sl.LAGEN)
    assert "komma-en" in [b.naam for b in bev]
