# /// script
# requires-python = "==3.12.*"
# dependencies = ["faster-whisper==1.2.1", "av<17"]
# ///
"""Schrijf alle video's en geluidsopnames in een map uit, op je eigen computer.

Gebruik (Windows, macOS en Linux):
  uv run opnames_naar_tekst.py "<map of bestand>" --lijst     alleen tonen wat er ligt
  uv run opnames_naar_tekst.py "<map of bestand>"             uitschrijven

Elke opname krijgt een eigen .md-bestand in de map "transcripten", met een
tijdstempel per alinea. Wat al is uitgeschreven wordt overgeslagen, dus je kunt
het script altijd opnieuw draaien. Het geluid verlaat je computer niet. Alleen
het spraakmodel wordt de eerste keer gedownload van Hugging Face.
"""

import argparse
import fnmatch
import os
import platform
import sys
import time
from datetime import date
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

VIDEO = {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".wmv", ".mpg", ".mpeg"}
GELUID = {".mp3", ".m4a", ".wav", ".flac", ".aac", ".ogg", ".opus", ".wma"}
UITVOERMAP = "transcripten"
OVERZICHT = "_overzicht.md"
ALINEA_SECONDEN = 45
ALINEA_MAXIMUM = 90
BUNDEL = 8  # aantal stukken van maximaal 30 seconden die het model tegelijk doet


def tijd(seconden: float) -> str:
    s = int(seconden)
    return f"{s // 3600:02d}:{s % 3600 // 60:02d}:{s % 60:02d}"


def zoek_opnames(invoer: list[Path], zonder: list[str], uitvoer: Path) -> list[tuple[Path, Path]]:
    """Geef (bronbestand, relatief pad voor de uitvoer) per opname."""
    gevonden: dict[Path, Path] = {}
    for pad in invoer:
        bestanden = [pad] if pad.is_file() else sorted(pad.rglob("*"))
        basis = pad.parent if pad.is_file() else pad
        for bestand in bestanden:
            if bestand.suffix.lower() not in VIDEO | GELUID or not bestand.is_file():
                continue
            if bestand.name.startswith("._") or uitvoer in bestand.parents:
                continue
            relatief = bestand.relative_to(basis)
            if any(past(relatief, patroon) for patroon in zonder):
                continue
            gevonden.setdefault(bestand, relatief)
    return list(gevonden.items())


def past(relatief: Path, patroon: str) -> bool:
    """Een patroon past op het hele pad of op een los map- of bestandsnaamdeel."""
    patroon = patroon.replace("\\", "/").rstrip("/").lower()
    delen = [deel.lower() for deel in relatief.parts]
    return fnmatch.fnmatchcase("/".join(delen), patroon) or any(
        fnmatch.fnmatchcase(deel, patroon) for deel in delen
    )


def doelpad(uitvoer: Path, relatief: Path) -> Path:
    # De extensie blijft in de naam, anders schrijven les1.mp4 en les1.mp3 over elkaar.
    return uitvoer / relatief.parent / f"{relatief.name}.md"


def is_klaar(bron: Path, doel: Path) -> bool:
    return doel.exists() and doel.stat().st_mtime >= bron.stat().st_mtime


def lengte(bron: Path) -> float | None:
    """Duur in seconden, None als er geen leesbaar geluidsspoor in zit."""
    import av

    try:
        with av.open(str(bron)) as bestand:
            if not bestand.streams.audio:
                return None
            spoor = bestand.streams.audio[0]
            if bestand.duration:
                return bestand.duration / av.time_base
            if spoor.duration and spoor.time_base:
                return float(spoor.duration * spoor.time_base)
            return 0.0
    except (av.FFmpegError, OSError):
        return None


def alineas(segmenten) -> list[tuple[float, str]]:
    """Voeg korte segmenten samen tot alinea's die op een zinseinde breken."""
    uit: list[tuple[float, str]] = []
    begin, tekst = None, []
    for start, einde, zin in segmenten:
        zin = zin.strip()
        if not zin:
            continue
        if begin is None:
            begin = start
        tekst.append(zin)
        duur = einde - begin
        if (duur >= ALINEA_SECONDEN and zin[-1] in ".?!") or duur >= ALINEA_MAXIMUM:
            uit.append((begin, " ".join(tekst)))
            begin, tekst = None, []
    if tekst:
        uit.append((begin, " ".join(tekst)))
    return uit


def maak_tekst(relatief: Path, duur: float, taal: str, model: str, stukken: list[tuple[float, str]]) -> str:
    kop = [
        f"# {relatief.stem}",
        "",
        f"- Opname: {relatief.as_posix()}",
        f"- Duur: {tijd(duur)}",
        f"- Taal: {taal}",
        f"- Uitgeschreven: {date.today().isoformat()} met Whisper ({model}), niet nagelezen",
        "",
    ]
    if not stukken:
        kop += ["Geen spraak gevonden in deze opname.", ""]
    for begin, tekst in stukken:
        kop += [f"[{tijd(begin)}] {tekst}", ""]
    return "\n".join(kop)


class Uitschrijver:
    """Laadt het spraakmodel en valt van de grafische chip terug op de processor."""

    def __init__(self, model: str, apparaat: str):
        if apparaat == "auto":
            apple_chip = sys.platform == "darwin" and platform.machine() == "arm64"
            apparaat = "mps" if apple_chip else "cpu"
        self.model_naam = model
        self.laad(apparaat)

    def laad(self, apparaat: str) -> None:
        from faster_whisper import BatchedInferencePipeline, WhisperModel

        soort = "int8" if apparaat == "cpu" else "float16"
        self.apparaat = apparaat
        self.pijplijn = BatchedInferencePipeline(WhisperModel(self.model_naam, device=apparaat, compute_type=soort))

    def __call__(self, bron: Path, taal: str | None, duur: float) -> tuple[list[tuple[float, float, str]], str]:
        try:
            return self.draai(bron, taal, duur)
        except RuntimeError as fout:
            if self.apparaat == "cpu":
                raise
            print(f"  '{self.apparaat}' werkt hier niet ({fout}). Ik ga verder op de processor.")
            self.laad("cpu")
            return self.draai(bron, taal, duur)

    def draai(self, bron: Path, taal: str | None, duur: float) -> tuple[list[tuple[float, float, str]], str]:
        # Bij stilte verzint Whisper soms een zin. vad_filter slaat stiltes over.
        segmenten, info = self.pijplijn.transcribe(str(bron), language=taal, vad_filter=True, batch_size=BUNDEL)
        uit, gemeld = [], 0
        for s in segmenten:
            if duur and s.start >= duur:
                continue  # tekst na het einde van de opname is verzonnen
            uit.append((s.start, s.end, s.text))
            procent = int(100 * s.end / duur) if duur else 0
            if gemeld + 25 <= procent < 100:
                gemeld = procent - procent % 25
                print(f"  {gemeld}%")
        return uit, info.language


def schrijf(doel: Path, tekst: str) -> None:
    """Eerst naar een tijdelijk bestand, zodat een afgebroken run geen half transcript achterlaat."""
    doel.parent.mkdir(parents=True, exist_ok=True)
    tijdelijk = doel.with_name(doel.name + ".bezig")
    tijdelijk.write_text(tekst, encoding="utf-8")
    tijdelijk.replace(doel)


def schrijf_overzicht(uitvoer: Path) -> int:
    regels = ["# Overzicht van alle transcripten", ""]
    aantal = 0
    for bestand in sorted(uitvoer.rglob("*.md")):
        if bestand.name == OVERZICHT:
            continue
        duur = next(
            (r.removeprefix("- Duur: ") for r in bestand.read_text(encoding="utf-8").splitlines()[:8]
             if r.startswith("- Duur: ")),
            "onbekend",
        )
        regels.append(f"- `{bestand.relative_to(uitvoer).as_posix()}` ({duur})")
        aantal += 1
    schrijf(uitvoer / OVERZICHT, "\n".join(regels) + "\n")
    return aantal


def main() -> int:
    for stroom in (sys.stdout, sys.stderr):
        stroom.reconfigure(encoding="utf-8", line_buffering=True)

    p = argparse.ArgumentParser(description="Schrijf video's en geluidsopnames uit op je eigen computer.")
    p.add_argument("invoer", nargs="+", type=Path, help="map(pen) of losse bestanden")
    p.add_argument("--lijst", action="store_true", help="toon alleen wat er ligt en hoe lang het duurt")
    p.add_argument("--uitvoer", type=Path, help=f"map voor de teksten (standaard '{UITVOERMAP}' in de eerste map)")
    p.add_argument("--zonder", action="append", default=[], metavar="PATROON",
                   help="sla een map of bestand over, bijvoorbeeld --zonder klanten --zonder '*intake*'")
    p.add_argument("--taal", help="bijvoorbeeld nl of en (standaard: per opname herkennen)")
    p.add_argument("--model", default="turbo", help="turbo (standaard), small op een trage computer, large-v3 voor de zwaarste")
    p.add_argument("--apparaat", default="auto", choices=["auto", "cpu", "mps", "cuda"],
                   help="auto kiest de grafische chip op een Mac met Apple-chip en anders de processor")
    p.add_argument("--opnieuw", action="store_true", help="schrijf ook uit wat al klaar is")
    a = p.parse_args()

    invoer = [pad.expanduser().resolve() for pad in a.invoer]
    for pad in invoer:
        if not pad.exists():
            print(f"Niet gevonden: {pad}", file=sys.stderr)
            return 2
    eerste = invoer[0].parent if invoer[0].is_file() else invoer[0]
    uitvoer = a.uitvoer.expanduser().resolve() if a.uitvoer else eerste / UITVOERMAP

    opnames = zoek_opnames(invoer, a.zonder, uitvoer)
    if not opnames:
        print("Geen video's of geluidsopnames gevonden.")
        return 0

    werk, onleesbaar, klaar = [], [], 0
    for bron, relatief in opnames:
        doel = doelpad(uitvoer, relatief)
        if is_klaar(bron, doel) and not a.opnieuw:
            klaar += 1
            continue
        duur = lengte(bron)
        (onleesbaar if duur is None else werk).append((bron, relatief, doel, duur))

    werk.sort(key=lambda w: w[3])
    for _, relatief, _, duur in werk:
        print(f"  {tijd(duur)}  {relatief.as_posix()}")
    for _, relatief, _, _ in onleesbaar:
        print(f"  geen leesbaar geluid  {relatief.as_posix()}")
    totaal = sum(w[3] for w in werk)
    print(f"\n{len(werk)} uit te schrijven ({tijd(totaal)}), {klaar} al klaar, {len(onleesbaar)} zonder leesbaar geluid.")
    if a.lijst or not werk:
        return 0

    print(f"\nSpraakmodel '{a.model}' laden. De eerste keer wordt het gedownload.")
    uitschrijven = Uitschrijver(a.model, a.apparaat)

    mislukt, gedaan, begin = [], 0.0, time.monotonic()
    for nummer, (bron, relatief, doel, duur) in enumerate(werk, 1):
        print(f"\n[{nummer}/{len(werk)}] {relatief.as_posix()} ({tijd(duur)})")
        try:
            segmenten, taal = uitschrijven(bron, a.taal, duur)
            schrijf(doel, maak_tekst(relatief, duur, taal, a.model, alineas(segmenten)))
        except Exception as fout:  # één kapotte opname mag de rest niet tegenhouden
            mislukt.append(relatief)
            print(f"  mislukt: {fout}", file=sys.stderr)
            continue
        gedaan += duur
        verstreken = time.monotonic() - begin
        rest = (totaal - gedaan) * verstreken / gedaan if gedaan else 0
        print(f"  klaar, nog ongeveer {tijd(rest)}")

    aantal = schrijf_overzicht(uitvoer)
    print(f"\n{len(werk) - len(mislukt)} uitgeschreven in {tijd(time.monotonic() - begin)}, {len(mislukt)} mislukt.")
    for relatief in mislukt:
        print(f"  mislukt: {relatief.as_posix()}")
    print(f"{aantal} transcripten in {uitvoer}")
    return 1 if mislukt else 0


if __name__ == "__main__":
    sys.exit(main())
