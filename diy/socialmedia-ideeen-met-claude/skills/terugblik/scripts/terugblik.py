"""Rekent uit wat werkte in een maand posts. Geen AI: elke keer dezelfde uitkomst.

Gebruik:
    python3 terugblik.py social/cijfers-2027-01.csv
    python3 terugblik.py social/cijfers-2027-01.csv --briefing social/briefing.md \\
        --vorige social/terugblik-2026-12.json --uit social/terugblik-2027-01.json

De cijfers staan in een CSV (puntkomma of komma) met de kolommen
datum, kanaal, format, pijler, weergaven, reacties, opslagen, deelacties. De kolommen hooktype en
verhaal mogen erbij. Met --plan social/maandplan-<maand>.csv zijn alleen datum, kanaal, weergaven
en de telkolommen nodig: het script zoekt format, pijler, hooktype en verhaal zelf op in het plan,
op datum en kanaal, en meldt welke rijen het niet vond.

Een lege cel is geen nul. Een post met een lege cel bij de weergaven of een telkolom telt niet mee
en staat in de uitvoer.

De regel, zo staat hij ook boven de uitkomst:
  - Score per post = som van de telkolommen / weergaven x 1.000. Standaard tellen reacties,
    opslagen en deelacties. Kies zelf met --telt.
  - Een weergave op TikTok is iets anders dan een weergave op LinkedIn. Daarom deelt het script
    elke score eerst door de mediaan van zijn eigen kanaal. 1,00 is een gewone post op dat kanaal.
  - Een kanaal met minder dan --min posts (standaard 3) krijgt geen eigen maat en telt niet mee.
  - Per pijler, format en hooktype de mediaan van die verhouding. Een groep onder --min posts:
    "te weinig". Staat de kolom verhaal erin, dan telt dat minimum verschillende verhalen: dezelfde
    video op Instagram en TikTok is één verhaal.
  - Meer: mediaan 1,25 of hoger. Minder: 0,75 of lager. Daartussen: gelijk.
  - Een voorstel voor de verdeling komt pas als de vorige terugblik (--vorige) voor dezelfde pijler
    dezelfde richting gaf. Er schuift hooguit 10 procentpunt per maand.

Exitcode 0 bij een uitkomst, 2 bij een bestand dat niet te lezen is.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

MEER = 1.25
MINDER = 0.75
MAX_SCHUIF = 10
VERPLICHT = ["datum", "kanaal", "format", "pijler", "weergaven"]


class Leesfout(Exception):
    """Een bestand dat niet in het afgesproken formaat staat."""


def telwaarde(waarde: str, wat: str) -> int | None:
    """Een telling uit een export: 1.234, 1,234 en 1 234 worden 1234. Leeg is onbekend (None), geen 0."""
    schoon = re.sub(r"[.,\s]", "", waarde or "")
    if schoon == "":
        return None
    if not schoon.isdigit():
        raise Leesfout(f"{wat}: '{waarde}' is geen telling.")
    return int(schoon)


def lees_csv(pad: Path, wat: str) -> tuple[list[str], list[dict[str, str]]]:
    if not pad.is_file():
        raise Leesfout(f"{wat} niet gevonden: {pad}")
    tekst = pad.read_text(encoding="utf-8-sig")
    eerste = tekst.splitlines()[0] if tekst else ""
    scheiding = ";" if eerste.count(";") >= eerste.count(",") else ","
    lezer = csv.DictReader(tekst.splitlines(), delimiter=scheiding)
    kop = [k.strip().lower() for k in (lezer.fieldnames or [])]
    rijen = [{(k or "").strip().lower(): (v or "").strip() for k, v in ruw.items()} for ruw in lezer]
    return kop, rijen


def lees_plan(pad: Path) -> dict[tuple[str, str], list[dict[str, str]]]:
    """Het maandplan, per datum en kanaal. Daarmee koppelt het script zelf format, pijler,
    hooktype en verhaal aan de cijfers: dat is geen werk meer voor een model."""
    kop, rijen = lees_csv(pad, "Plan")
    ontbreekt = [k for k in ("datum", "kanaal", "format", "pijler") if k not in kop]
    if ontbreekt:
        raise Leesfout(f"Het plan mist de kolommen: {', '.join(ontbreekt)}.")
    index: defaultdict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
    for rij in rijen:
        index[(rij["datum"], rij["kanaal"].lower())].append(rij)
    return index


def lees_cijfers(pad: Path, telt: list[str], plan: dict | None = None) -> tuple[list[dict], dict[str, list[int]]]:
    kop, rijen = lees_csv(pad, "Cijfers")
    verplicht = ["datum", "kanaal", "weergaven"] if plan is not None else VERPLICHT
    ontbreekt = [k for k in verplicht + telt if k not in kop]
    if ontbreekt:
        raise Leesfout(f"De cijfers missen de kolommen: {', '.join(ontbreekt)}.")
    posts = []
    meldingen: dict[str, list[int]] = {"niet_in_plan": [], "dubbel_in_plan": [], "onvolledig": []}
    for nr, rij in enumerate(rijen, start=2):
        if plan is not None:
            treffers = plan.get((rij["datum"], rij["kanaal"].lower()), [])
            if not treffers:
                meldingen["niet_in_plan"].append(nr)
                continue
            if len(treffers) > 1:
                meldingen["dubbel_in_plan"].append(nr)
                continue
            rij = {**rij, **{k: treffers[0].get(k, "") for k in ("format", "pijler", "hooktype", "verhaal")}}
        weergaven = telwaarde(rij["weergaven"], f"Regel {nr}, weergaven")
        tellingen = [telwaarde(rij[k], f"Regel {nr}, {k}") for k in telt]
        if weergaven is None or any(t is None for t in tellingen):
            meldingen["onvolledig"].append(nr)
            continue
        posts.append({
            "regel": nr,
            "datum": rij["datum"],
            "kanaal": rij["kanaal"].lower(),
            "format": rij["format"].lower(),
            "pijler": rij["pijler"].lower(),
            "hooktype": rij.get("hooktype", "").lower(),
            "verhaal": rij.get("verhaal", "").upper(),
            "weergaven": weergaven,
            "telling": sum(tellingen),
        })
    if not posts:
        raise Leesfout("Geen enkele bruikbare rij in de cijfers. Kijk naar de data, de kanaalnamen en lege cellen.")
    return posts, meldingen


def lees_verdeling(pad: Path) -> dict[str, float]:
    tekst = pad.read_text(encoding="utf-8")
    m = re.search(r"^##\s+Verdeling\s*$(.*?)(?=^##\s|\Z)", tekst, re.M | re.S | re.I)
    if not m:
        raise Leesfout("De briefing heeft geen kop '## Verdeling'.")
    rijen = [r.strip() for r in m.group(1).splitlines() if r.strip().startswith("|")]
    verdeling = {}
    for regel in rijen[2:]:
        cellen = [c.strip() for c in regel.strip("|").split("|")]
        try:
            verdeling[cellen[0].lower()] = float(cellen[1].replace("%", "").replace(",", ".").strip())
        except (IndexError, ValueError) as fout:
            raise Leesfout(f"Rij in Verdeling niet te lezen: {regel}") from fout
    return verdeling


def oordeel(mediaan: float) -> str:
    if mediaan >= MEER:
        return "meer"
    if mediaan <= MINDER:
        return "minder"
    return "gelijk"


def bereken(posts: list[dict], minimum: int) -> dict:
    zonder_weergaven = [p for p in posts if p["weergaven"] == 0]
    bruikbaar = [p for p in posts if p["weergaven"] > 0]
    for p in bruikbaar:
        p["score"] = p["telling"] / p["weergaven"] * 1000

    per_kanaal: defaultdict[str, list[float]] = defaultdict(list)
    for p in bruikbaar:
        per_kanaal[p["kanaal"]].append(p["score"])
    kanalen = {}
    maat = {}
    for kanaal, scores in sorted(per_kanaal.items()):
        med = statistics.median(scores)
        genoeg = len(scores) >= minimum and med > 0
        kanalen[kanaal] = {"posts": len(scores), "mediaan_score": round(med, 2), "telt_mee": genoeg}
        if genoeg:
            maat[kanaal] = med

    vergeleken = [p for p in bruikbaar if p["kanaal"] in maat]
    for p in vergeleken:
        p["index"] = p["score"] / maat[p["kanaal"]]

    # Dezelfde video op Instagram en TikTok is twee metingen van één verhaal. Staat de kolom
    # verhaal in de cijfers, dan telt het minimum per groep verschillende verhalen, geen posts.
    met_verhaal = bool(vergeleken) and all(p["verhaal"] for p in vergeleken)
    groepen = {}
    for veld in ("pijler", "format", "hooktype"):
        per_groep: defaultdict[str, list[dict]] = defaultdict(list)
        for p in vergeleken:
            if p[veld]:
                per_groep[p[veld]].append(p)
        uitkomst = {}
        for naam, leden in sorted(per_groep.items()):
            waarden = [p["index"] for p in leden]
            verhalen = len({p["verhaal"] for p in leden}) if met_verhaal else None
            telt = verhalen if met_verhaal else len(waarden)
            g = {"posts": len(waarden), "verhalen": verhalen}
            if telt < minimum:
                g.update({"mediaan": None, "oordeel": "te weinig"})
            else:
                med = statistics.median(waarden)
                g.update({"mediaan": round(med, 2), "oordeel": oordeel(med)})
            uitkomst[naam] = g
        groepen[veld] = uitkomst

    return {
        "posts_totaal": len(posts),
        "posts_zonder_weergaven": [p["regel"] for p in zonder_weergaven],
        "posts_vergeleken": len(vergeleken),
        "kanalen": kanalen,
        "groepen": groepen,
        "telt_verhalen": met_verhaal,
    }


def voorstel(verdeling: dict[str, float], nu: dict[str, dict], vorige: dict[str, str]) -> tuple[dict[str, int], dict[str, str]]:
    """Schuift hooguit MAX_SCHUIF procentpunt, alleen voor pijlers die twee maanden dezelfde kant op wijzen."""
    meer = [p for p in verdeling if nu.get(p, {}).get("oordeel") == "meer" and vorige.get(p) == "meer"]
    minder = [p for p in verdeling if nu.get(p, {}).get("oordeel") == "minder" and vorige.get(p) == "minder"]
    redenen = {p: "gelijk gebleven" for p in verdeling}
    if not meer and not minder:
        return {p: round(a) for p, a in verdeling.items()}, redenen

    gevers = minder or [p for p in verdeling if p not in meer]
    nemers = meer or [p for p in verdeling if p not in minder]
    schuif = min(MAX_SCHUIF, sum(verdeling[p] for p in gevers))
    nieuw = dict(verdeling)
    som_gevers = sum(verdeling[p] for p in gevers)
    som_nemers = sum(verdeling[p] for p in nemers)
    for p in gevers:
        nieuw[p] -= schuif * verdeling[p] / som_gevers if som_gevers else 0
    for p in nemers:
        nieuw[p] += schuif * (verdeling[p] / som_nemers if som_nemers else 1 / len(nemers))
    def aantal(p: str) -> str:
        g = nu.get(p, {})
        return f"{g['verhalen']} verhalen" if g.get("verhalen") is not None else f"{g.get('posts', 0)} posts"

    for p in meer:
        redenen[p] = f"twee maanden boven de rest, deze maand op {aantal(p)}"
    for p in minder:
        redenen[p] = f"twee maanden onder de rest, deze maand op {aantal(p)}"
    for p in gevers:
        if p not in minder:
            redenen[p] = "levert in voor de pijler die werkte"
    for p in nemers:
        if p not in meer:
            redenen[p] = "krijgt wat de zwakke pijler inlevert"

    afgerond = {p: int(a) for p, a in nieuw.items()}
    rest = 100 - sum(afgerond.values())
    for p in sorted(nieuw, key=lambda q: nieuw[q] - int(nieuw[q]), reverse=True)[:max(rest, 0)]:
        afgerond[p] += 1
    return afgerond, redenen


def getal_nl(waarde: float | None) -> str:
    return "-" if waarde is None else f"{waarde:.2f}".replace(".", ",")


def verslag(uitkomst: dict, telt: list[str], minimum: int, maand: str,
            verdeling: dict[str, float] | None, nieuw: dict[str, int] | None,
            redenen: dict[str, str] | None, vorige_gelezen: bool) -> str:
    r = [f"# Terugblik {maand}", ""]
    eenheid = "verschillende verhalen" if uitkomst["telt_verhalen"] else "posts"
    r.append(f"**De regel.** Score per post = ({' + '.join(telt)}) / weergaven x 1.000. "
             "Elke score gedeeld door de mediaan van zijn eigen kanaal: 1,00 is een gewone post op dat kanaal. "
             f"Per groep de mediaan. Minder dan {minimum} {eenheid}: te weinig. "
             f"Meer vanaf {getal_nl(MEER)}, minder vanaf {getal_nl(MINDER)}. "
             f"De verdeling schuift pas als de vorige maand dezelfde kant op wees, hooguit {MAX_SCHUIF} procentpunt.")
    r.append("")
    r.append(f"{uitkomst['posts_totaal']} posts gelezen, {uitkomst['posts_vergeleken']} vergeleken.")
    if not uitkomst["telt_verhalen"]:
        r.append("Zonder kolom verhaal telt dezelfde video op twee kanalen als twee posts. Zet de kolom erbij voor een strengere telling.")
    if uitkomst["posts_zonder_weergaven"]:
        regels = ", ".join(str(n) for n in uitkomst["posts_zonder_weergaven"])
        r.append(f"Zonder weergaven en dus niet meegeteld: regel {regels}.")
    teksten = {
        "niet_in_plan": "Niet in het plan gevonden op datum en kanaal, dus niet meegeteld",
        "dubbel_in_plan": "Meer dan één post in het plan op die datum en dat kanaal, dus niet meegeteld",
        "onvolledig": "Een lege cel bij de weergaven of een telkolom, dus niet meegeteld",
    }
    for sleutel, tekst in teksten.items():
        if uitkomst.get("meldingen", {}).get(sleutel):
            r.append(f"{tekst}: regel {', '.join(str(n) for n in uitkomst['meldingen'][sleutel])}.")
    r.append("")
    r.append("## Per kanaal")
    r.append("")
    r.append("| Kanaal | Posts | Mediaan score | Telt mee |")
    r.append("|---|---|---|---|")
    for kanaal, k in uitkomst["kanalen"].items():
        r.append(f"| {kanaal} | {k['posts']} | {getal_nl(k['mediaan_score'])} | {'ja' if k['telt_mee'] else f'nee, minder dan {minimum} posts'} |")
    titels = {"pijler": "Per pijler", "format": "Per format", "hooktype": "Per hooktype"}
    for veld, titel in titels.items():
        groep = uitkomst["groepen"].get(veld) or {}
        if not groep:
            continue
        r.append("")
        r.append(f"## {titel}")
        r.append("")
        if uitkomst["telt_verhalen"]:
            r.append("| Groep | Posts | Verhalen | Mediaan t.o.v. kanaal | Oordeel |")
            r.append("|---|---|---|---|---|")
        else:
            r.append("| Groep | Posts | Mediaan t.o.v. kanaal | Oordeel |")
            r.append("|---|---|---|---|")
        for naam, g in sorted(groep.items(), key=lambda kv: (kv[1]["mediaan"] is None, -(kv[1]["mediaan"] or 0))):
            verhalen = f" {g['verhalen']} |" if uitkomst["telt_verhalen"] else ""
            r.append(f"| {naam} | {g['posts']} |{verhalen} {getal_nl(g['mediaan'])} | {g['oordeel']} |")
    if verdeling is not None and nieuw is not None and redenen is not None:
        r.append("")
        r.append("## Voorstel verdeling")
        r.append("")
        if not vorige_gelezen:
            r.append("Geen vorige terugblik meegegeven. Eén maand is een vermoeden: de verdeling blijft staan.")
            r.append("")
        r.append("| Pijler | Nu | Voorstel | Reden |")
        r.append("|---|---|---|---|")
        for pijler, aandeel in verdeling.items():
            r.append(f"| {pijler} | {aandeel:g}% | {nieuw[pijler]}% | {redenen[pijler]} |")
    r.append("")
    r.append("**Wat dit niet zegt.** Waarom iets werkte, staat niet in deze cijfers. Een groep kan winnen door "
             "één onderwerp, een tijdstip of toeval. Behandel elke verklaring als vermoeden en toets hem volgende maand. "
             "Of een opening mensen vasthoudt, zie je aan de kijkduur in de app, niet aan deze score.")
    return "\n".join(r) + "\n"


def bepaal_maand(posts: list[dict]) -> str:
    maanden = Counter(p["datum"][:7] for p in posts if re.match(r"^\d{4}-\d{2}", p["datum"]))
    return maanden.most_common(1)[0][0] if maanden else "onbekend"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Rekent uit wat werkte, per kanaal, pijler, format en hooktype.")
    parser.add_argument("cijfers", help="CSV met de cijfers per post.")
    parser.add_argument("--telt", default="reacties,opslagen,deelacties", help="Kolommen die meetellen, met komma's.")
    parser.add_argument("--min", type=int, default=3, dest="minimum", help="Minimum aantal posts per groep.")
    parser.add_argument("--plan", help="Het maandplan als CSV. Het script koppelt dan zelf format, pijler, hooktype en verhaal op datum en kanaal.")
    parser.add_argument("--briefing", help="social/briefing.md, voor het voorstel voor de verdeling.")
    parser.add_argument("--vorige", help="JSON van de vorige terugblik.")
    parser.add_argument("--uit", help="Schrijf de uitkomst als JSON, voor de volgende maand.")
    args = parser.parse_args(argv)

    telt = [k.strip().lower() for k in args.telt.split(",") if k.strip()]
    try:
        plan = lees_plan(Path(args.plan)) if args.plan else None
        posts, meldingen = lees_cijfers(Path(args.cijfers), telt, plan)
        verdeling = lees_verdeling(Path(args.briefing)) if args.briefing else None
        vorige: dict[str, str] = {}
        if args.vorige:
            pad = Path(args.vorige)
            if not pad.is_file():
                raise Leesfout(f"Vorige terugblik niet gevonden: {pad}")
            vorige = json.loads(pad.read_text(encoding="utf-8")).get("oordeel_pijler", {})
    except (Leesfout, json.JSONDecodeError) as fout:
        print(f"NIET TE LEZEN: {fout}")
        return 2

    uitkomst = bereken(posts, args.minimum)
    uitkomst["meldingen"] = meldingen
    maand = bepaal_maand(posts)
    nieuw = redenen = None
    if verdeling is not None:
        nieuw, redenen = voorstel(verdeling, uitkomst["groepen"]["pijler"], vorige)
    print(verslag(uitkomst, telt, args.minimum, maand, verdeling, nieuw, redenen, bool(args.vorige)), end="")

    if args.uit:
        samenvatting = {
            "maand": maand,
            "regel": {"telt": telt, "minimum": args.minimum, "meer": MEER, "minder": MINDER, "max_schuif": MAX_SCHUIF},
            "oordeel_pijler": {p: g["oordeel"] for p, g in uitkomst["groepen"]["pijler"].items()},
            "uitkomst": uitkomst,
        }
        Path(args.uit).write_text(json.dumps(samenvatting, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
