"""Tests voor opnames_naar_tekst.py.

  uv run --python 3.12 --with pytest --with faster-whisper==1.2.1 --with "av<17" pytest opnames-naar-tekst/tests

Met OPNAMES_ECHT=1 draait ook de echte uitschrijftest. Die downloadt het
spraakmodel en een publieke opname van elf seconden (Kennedy, 1961).
"""

import os
import subprocess
import sys
import urllib.request
from pathlib import Path

import av
import pytest

SCRIPTS = Path(__file__).parents[1] / "skills" / "opnames-naar-tekst" / "scripts"
sys.path.insert(0, str(SCRIPTS))
import opnames_naar_tekst as o  # noqa: E402

KENNEDY = "https://github.com/openai/whisper/raw/main/tests/jfk.flac"


def maak_wav(pad: Path, seconden: int = 2) -> Path:
    import wave

    pad.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(pad), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(b"\0\0" * 16000 * seconden)
    return pad


def draai(*argumenten: object) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(SCRIPTS / "opnames_naar_tekst.py"), *map(str, argumenten)],
        capture_output=True, text=True, encoding="utf-8",
    )


def test_vindt_opnames_in_submappen_en_negeert_de_rest(tmp_path):
    maak_wav(tmp_path / "Módule 1" / "les één.wav")
    maak_wav(tmp_path / "transcripten" / "oud.wav")
    maak_wav(tmp_path / "._les.wav")
    (tmp_path / "notities.docx").write_text("x")
    gevonden = o.zoek_opnames([tmp_path], [], tmp_path / "transcripten")
    assert [r.as_posix() for _, r in gevonden] == ["Módule 1/les één.wav"]


@pytest.mark.parametrize("patroon", ["klanten", "Klanten", "*intake*", "klanten/*", "klanten\\intake.wav", "klanten/"])
def test_zonder_slaat_map_of_bestand_over(tmp_path, patroon):
    maak_wav(tmp_path / "klanten" / "intake.wav")
    maak_wav(tmp_path / "les.wav")
    gevonden = o.zoek_opnames([tmp_path], [patroon], tmp_path / "transcripten")
    assert [r.name for _, r in gevonden] == ["les.wav"]


def test_zelfde_naam_met_andere_extensie_krijgt_eigen_bestand(tmp_path):
    assert o.doelpad(tmp_path, Path("les.mp4")) != o.doelpad(tmp_path, Path("les.mp3"))


def test_klaar_tot_de_opname_wijzigt(tmp_path):
    bron, doel = maak_wav(tmp_path / "les.wav"), tmp_path / "les.wav.md"
    assert not o.is_klaar(bron, doel)
    doel.write_text("x")
    os.utime(bron, (100, 100))
    os.utime(doel, (200, 200))
    assert o.is_klaar(bron, doel)
    os.utime(bron, (300, 300))
    assert not o.is_klaar(bron, doel)


def test_alineas_breken_op_een_zinseinde_en_uiterlijk_bij_het_maximum():
    met_punten = [(i * 10, i * 10 + 10, f"Zin {i}.") for i in range(10)]
    assert [begin for begin, _ in o.alineas(met_punten)] == [0, 50]
    zonder_punten = [(i * 10, i * 10 + 10, f"stuk {i}") for i in range(12)]
    assert [begin for begin, _ in o.alineas(zonder_punten)] == [0, 90]


def test_kapot_bestand_heeft_geen_lengte(tmp_path):
    kapot = tmp_path / "kapot.mp4"
    kapot.write_text("geen video")
    assert o.lengte(kapot) is None
    assert o.lengte(maak_wav(tmp_path / "goed.wav")) == pytest.approx(2, abs=0.1)


def test_grafische_chip_valt_terug_op_de_processor(monkeypatch):
    geladen = []

    def laad(self, apparaat):
        geladen.append(apparaat)
        self.apparaat = apparaat

    def draai_nep(self, bron, taal, duur):
        if self.apparaat != "cpu":
            raise RuntimeError("geen chip")
        return [(0, 1, "ok")], "nl"

    monkeypatch.setattr(o.Uitschrijver, "laad", laad)
    monkeypatch.setattr(o.Uitschrijver, "draai", draai_nep)
    assert o.Uitschrijver("turbo", "mps")(Path("x"), None, 1) == ([(0, 1, "ok")], "nl")
    assert geladen == ["mps", "cpu"]


def test_tekst_na_het_einde_valt_weg():
    from types import SimpleNamespace as N

    uitschrijven = o.Uitschrijver.__new__(o.Uitschrijver)
    stukken = [N(start=0, end=9, text="Tot de volgende keer."), N(start=10, end=40, text="Thank you.")]
    uitschrijven.pijplijn = N(transcribe=lambda *a, **k: (iter(stukken), N(language="nl")))
    assert uitschrijven.draai(Path("x"), None, 10) == ([(0, 9, "Tot de volgende keer.")], "nl")


def test_lijst_schrijft_niets(tmp_path):
    maak_wav(tmp_path / "les één.wav")
    uit = draai(tmp_path, "--lijst")
    assert uit.returncode == 0, uit.stderr
    assert "les één.wav" in uit.stdout
    assert "1 uit te schrijven (00:00:02)" in uit.stdout
    assert not (tmp_path / "transcripten").exists()


def test_map_die_niet_bestaat(tmp_path):
    assert draai(tmp_path / "weg", "--lijst").returncode == 2


def maak_video(geluid: Path, pad: Path) -> None:
    """Zet een geluidsopname in een mp4 met beeld, zoals een opgenomen training."""
    pad.parent.mkdir(parents=True, exist_ok=True)
    with av.open(str(geluid)) as bron, av.open(str(pad), "w") as doel:
        beeld = doel.add_stream("mpeg4", rate=5)
        beeld.width, beeld.height, beeld.pix_fmt = 160, 120, "yuv420p"
        spoor = doel.add_stream("aac", rate=44100)
        for _ in range(55):
            frame = av.VideoFrame(160, 120, "yuv420p")
            for vlak in frame.planes:
                vlak.update(b"\x80" * vlak.buffer_size)
            doel.mux(beeld.encode(frame))
        doel.mux(beeld.encode())
        for frame in bron.decode(audio=0):
            doel.mux(spoor.encode(frame))
        doel.mux(spoor.encode())


@pytest.mark.skipif(os.environ.get("OPNAMES_ECHT") != "1", reason="zet OPNAMES_ECHT=1 voor de echte test")
def test_echte_video_wordt_tekst(tmp_path):
    geluid = tmp_path / "bron.flac"
    urllib.request.urlretrieve(KENNEDY, geluid)
    opnames = tmp_path / "mijn opnames"
    video = opnames / "Módule 1" / "les één.mp4"
    maak_video(geluid, video)
    (opnames / "kapot.mp4").write_text("geen video")

    eerste = draai(opnames)
    print(eerste.stdout, eerste.stderr)
    assert eerste.returncode == 0, eerste.stderr
    tekst = (opnames / "transcripten" / "Módule 1" / "les één.mp4.md").read_text(encoding="utf-8")
    assert "what your country can do for you" in tekst
    assert "[00:00:00]" in tekst
    assert "Módule 1/les één.mp4.md" in (opnames / "transcripten" / "_overzicht.md").read_text(encoding="utf-8")

    tweede = draai(opnames)
    assert "0 uit te schrijven" in tweede.stdout and "1 al klaar" in tweede.stdout
