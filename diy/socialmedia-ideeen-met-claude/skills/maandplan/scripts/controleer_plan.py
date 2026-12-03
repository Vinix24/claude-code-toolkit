"""Controleert een maandplan tegen je briefing. Geen AI: elke keer dezelfde uitkomst.

Gebruik:
    python3 controleer_plan.py --briefing social/briefing.md
    python3 controleer_plan.py social/maandplan-2027-01.csv --briefing social/briefing.md

Zonder plan toetst het alleen of de tabellen Verdeling en Ritme in de briefing te lezen zijn.

De regels:
  1. Elke rij heeft een geldige datum, een kanaal uit Ritme en een pijler uit Verdeling.
  2. Elke rij heeft een verhaal, een idee en een hook.
  3. Een verhaal staat hooguit één keer per kanaal in de maand. Op een ander kanaal mag het terugkomen.
  4. Een video (reel of video) heeft een filmdag op of vóór de postdatum.
  5. Ritme: in een week die helemaal in de maand valt, staat per kanaal precies het aantal uit Ritme.
     In een gebroken week aan het begin of eind van de maand hooguit dat aantal.
  6. Verdeling: per pijler wijkt het aantal posts hooguit één af van aandeel x totaal, afgerond.

Exitcode 0 als alles klopt, 1 bij een fout, 2 bij een bestand dat niet te lezen is.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

VIDEO = {"reel", "video"}
KOLOMMEN = ["datum", "kanaal", "format", "pijler", "verhaal", "idee", "hooktype", "hook", "filmdag"]


class Leesfout(Exception):
    """Een bestand dat niet in het afgesproken formaat staat."""


def sectietabel(tekst: str, kop: str) -> list[list[str]]:
    """De rijen van de eerste tabel onder `## <kop>`, zonder kopregel en scheidingsregel."""
    m = re.search(rf"^##\s+{re.escape(kop)}\s*$(.*?)(?=^##\s|\Z)", tekst, re.M | re.S | re.I)
    if not m:
        raise Leesfout(f"De briefing heeft geen kop '## {kop}'.")
    rijen = []
    for regel in m.group(1).splitlines():
        regel = regel.strip()
        if not regel.startswith("|"):
            if rijen:
                break
            continue
        cellen = [c.strip() for c in regel.strip("|").split("|")]
        rijen.append(cellen)
    if len(rijen) < 3:
        raise Leesfout(f"Onder '## {kop}' staat geen tabel met minstens één rij.")
    return rijen[2:]


def getal(waarde: str, wat: str) -> float:
    schoon = waarde.replace("%", "").replace(",", ".").strip()
    try:
        return float(schoon)
    except ValueError as fout:
        raise Leesfout(f"{wat}: '{waarde}' is geen getal.") from fout


def lees_briefing(pad: Path) -> tuple[dict[str, float], dict[str, int]]:
    """Verdeling (pijler -> aandeel in procent) en Ritme (kanaal -> posts per week)."""
    if not pad.is_file():
        raise Leesfout(f"Briefing niet gevonden: {pad}")
    tekst = pad.read_text(encoding="utf-8")
    verdeling: dict[str, float] = {}
    for rij in sectietabel(tekst, "Verdeling"):
        if len(rij) < 2 or not rij[0]:
            raise Leesfout(f"Rij in Verdeling heeft geen pijler en aandeel: {rij}")
        verdeling[rij[0].lower()] = getal(rij[1], f"Aandeel van {rij[0]}")
    ritme: dict[str, int] = {}
    for rij in sectietabel(tekst, "Ritme"):
        if len(rij) < 2 or not rij[0]:
            raise Leesfout(f"Rij in Ritme heeft geen kanaal en aantal: {rij}")
        aantal = getal(rij[1], f"Ritme van {rij[0]}")
        if aantal != int(aantal) or aantal < 0:
            raise Leesfout(f"Ritme van {rij[0]} moet een heel getal zijn, niet '{rij[1]}'.")
        ritme[rij[0].lower()] = int(aantal)
    som = sum(verdeling.values())
    if abs(som - 100) > 1:
        raise Leesfout(f"De aandelen in Verdeling tellen op tot {som:g}%, niet 100%.")
    return verdeling, ritme


def datum(waarde: str) -> dt.date | None:
    try:
        return dt.date.fromisoformat(waarde.strip())
    except ValueError:
        return None


def lees_plan(pad: Path) -> list[dict[str, str]]:
    if not pad.is_file():
        raise Leesfout(f"Plan niet gevonden: {pad}")
    tekst = pad.read_text(encoding="utf-8-sig")
    eerste = tekst.splitlines()[0] if tekst else ""
    scheiding = ";" if eerste.count(";") >= eerste.count(",") else ","
    lezer = csv.DictReader(tekst.splitlines(), delimiter=scheiding)
    kop = [k.strip().lower() for k in (lezer.fieldnames or [])]
    ontbreekt = [k for k in KOLOMMEN if k not in kop]
    if ontbreekt:
        raise Leesfout(f"Het plan mist de kolommen: {', '.join(ontbreekt)}.")
    return [{(k or "").strip().lower(): (v or "").strip() for k, v in rij.items()} for rij in lezer]


def bepaal_maand(rijen: list[dict[str, str]], opgegeven: str | None) -> tuple[int, int]:
    if opgegeven:
        jaar, maand = opgegeven.split("-")
        return int(jaar), int(maand)
    data = [d for d in (datum(r["datum"]) for r in rijen) if d]
    if not data:
        raise Leesfout("Geen enkele geldige datum in het plan.")
    (jaar, maand), _ = Counter((d.year, d.month) for d in data).most_common(1)[0]
    return jaar, maand


def controleer(rijen: list[dict[str, str]], verdeling: dict[str, float], ritme: dict[str, int],
               jaar: int, maand: int) -> tuple[list[str], list[str]]:
    fouten: list[str] = []
    overzicht: list[str] = []
    per_kanaal_verhaal: Counter[tuple[str, str]] = Counter()
    per_week: defaultdict[tuple[int, int], Counter[str]] = defaultdict(Counter)
    per_pijler: Counter[str] = Counter()

    for nr, rij in enumerate(rijen, start=2):
        d = datum(rij["datum"])
        kanaal = rij["kanaal"].lower()
        pijler = rij["pijler"].lower()
        if d is None:
            fouten.append(f"Regel {nr}: datum '{rij['datum']}' is geen geldige datum (JJJJ-MM-DD).")
        elif (d.year, d.month) != (jaar, maand):
            fouten.append(f"Regel {nr}: {d} valt buiten {jaar}-{maand:02d}.")
        if kanaal not in ritme:
            fouten.append(f"Regel {nr}: kanaal '{rij['kanaal']}' staat niet in Ritme ({', '.join(ritme)}).")
        if pijler not in verdeling:
            fouten.append(f"Regel {nr}: pijler '{rij['pijler']}' staat niet in Verdeling ({', '.join(verdeling)}).")
        for veld in ("verhaal", "idee", "hook"):
            if not rij[veld]:
                fouten.append(f"Regel {nr}: '{veld}' is leeg.")
        if rij["verhaal"]:
            per_kanaal_verhaal[(kanaal, rij["verhaal"].upper())] += 1
        if rij["format"].lower() in VIDEO:
            film = datum(rij["filmdag"]) if rij["filmdag"] else None
            if film is None:
                fouten.append(f"Regel {nr}: video zonder geldige filmdag.")
            elif d is not None and film > d:
                fouten.append(f"Regel {nr}: filmdag {film} ligt na de postdatum {d}.")
        if d is not None and (d.year, d.month) == (jaar, maand):
            iso = d.isocalendar()
            per_week[(iso[0], iso[1])][kanaal] += 1
        if pijler in verdeling:
            per_pijler[pijler] += 1

    for (kanaal, verhaal), aantal in sorted(per_kanaal_verhaal.items()):
        if aantal > 1:
            fouten.append(f"Verhaal {verhaal} staat {aantal} keer op {kanaal}. Hooguit één keer per kanaal.")

    eerste = dt.date(jaar, maand, 1)
    volgende = dt.date(jaar + (maand == 12), maand % 12 + 1, 1)
    weken: dict[tuple[int, int], list[dt.date]] = defaultdict(list)
    dag = eerste
    while dag < volgende:
        iso = dag.isocalendar()
        weken[(iso[0], iso[1])].append(dag)
        dag += dt.timedelta(days=1)
    for week, dagen in sorted(weken.items()):
        heel = len(dagen) == 7
        for kanaal, doel in ritme.items():
            telt = per_week[week][kanaal]
            label = f"week {week[1]} ({dagen[0]} t/m {dagen[-1]})"
            if heel and telt != doel:
                fouten.append(f"Ritme {kanaal}, {label}: {telt} posts, moet {doel} zijn.")
            elif not heel and telt > doel:
                fouten.append(f"Ritme {kanaal}, {label} (gebroken week): {telt} posts, hooguit {doel}.")

    totaal = sum(per_pijler.values())
    overzicht.append(f"Totaal {len(rijen)} posts in {jaar}-{maand:02d}.")
    for pijler, aandeel in verdeling.items():
        doel = round(totaal * aandeel / 100)
        telt = per_pijler[pijler]
        overzicht.append(f"Pijler {pijler}: {telt} posts, doel {doel} ({aandeel:g}%).")
        if abs(telt - doel) > 1:
            fouten.append(f"Verdeling {pijler}: {telt} posts, doel {doel} ({aandeel:g}% van {totaal}). Hooguit één ernaast.")
    return fouten, overzicht


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Controleert een maandplan tegen de briefing.")
    parser.add_argument("plan", nargs="?", help="Het maandplan als CSV (puntkomma of komma).")
    parser.add_argument("--briefing", required=True, help="social/briefing.md")
    parser.add_argument("--maand", help="JJJJ-MM. Zonder: de maand waar de meeste data in vallen.")
    args = parser.parse_args(argv)

    try:
        verdeling, ritme = lees_briefing(Path(args.briefing))
        if not args.plan:
            print("Briefing leesbaar.")
            print("Verdeling: " + ", ".join(f"{p} {a:g}%" for p, a in verdeling.items()))
            print("Ritme: " + ", ".join(f"{k} {n} per week" for k, n in ritme.items()))
            return 0
        rijen = lees_plan(Path(args.plan))
        jaar, maand = bepaal_maand(rijen, args.maand)
    except Leesfout as fout:
        print(f"NIET TE LEZEN: {fout}")
        return 2

    fouten, overzicht = controleer(rijen, verdeling, ritme, jaar, maand)
    print("De regels: ritme per kanaal per week, verdeling binnen één post, een verhaal één keer per kanaal,")
    print("elke video een filmdag op of vóór de postdatum, en geen lege velden.")
    print()
    for regel in overzicht:
        print(regel)
    print()
    if fouten:
        print(f"{len(fouten)} FOUT(EN):")
        for fout in fouten:
            print(f"- {fout}")
        return 1
    print("Plan klopt met de briefing.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
