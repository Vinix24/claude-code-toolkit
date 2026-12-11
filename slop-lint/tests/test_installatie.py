"""Installatietest: de map is pip-installeerbaar als distributie `slop-lint`.

Mission Control pint de linter op een commit en roept de regels in Python aan.
Daarom installeert deze test echt in een verse venv, buiten de bronmap."""
from __future__ import annotations

import shutil
import subprocess
import sys
import venv

import pytest

from conftest import LINTER, PAKKET

pytestmark = pytest.mark.installatie

INSTALLATIE_TIMEOUT = 300
AANROEP_TIMEOUT = 60


@pytest.fixture(scope="module")
def verse_venv(tmp_path_factory):
    map_ = tmp_path_factory.mktemp("venv")
    # Installeer vanuit een kopie: pip schrijft build/ en egg-info naast de bron.
    bron = tmp_path_factory.mktemp("bron") / "slop-lint"
    shutil.copytree(PAKKET, bron, ignore=shutil.ignore_patterns(
        ".venv", "build", "*.egg-info", "__pycache__", ".pytest_cache"))
    venv.EnvBuilder(with_pip=True).create(map_)
    bin_ = map_ / ("Scripts" if sys.platform == "win32" else "bin")
    python = bin_ / "python"
    gelukt = subprocess.run([str(python), "-m", "pip", "install", "-q", "--no-input",
                             "--disable-pip-version-check", str(bron)],
                            capture_output=True, text=True, timeout=INSTALLATIE_TIMEOUT)
    assert gelukt.returncode == 0, gelukt.stderr
    return python, bin_ / "slop-lint"


def test_installatie_geeft_importeerbare_module_met_toets_tekst(verse_venv, tmp_path):
    python, _ = verse_venv
    code = ("import slop_lint; "
            "l = slop_lint.bouw_lagen(slop_lint.laad_config(__import__('pathlib').Path('.'))); "
            "print(len(slop_lint.toets_tekst('Een zin \\u2014 met streep.', l)))")
    uit = subprocess.run([str(python), "-I", "-c", code], capture_output=True, text=True,
                         cwd=str(tmp_path), timeout=AANROEP_TIMEOUT)
    assert uit.returncode == 0, uit.stderr
    assert int(uit.stdout.strip()) >= 1


@pytest.mark.parametrize("tekst, verwacht", [
    ("Een zin — met streep. " + "vulling " * 60, 1),
    ("Een schone zin. " + "vulling " * 60, 0),
])
def test_console_script_geeft_dezelfde_exitcode_als_het_script(verse_venv, tmp_path, tekst, verwacht):
    _, console = verse_venv
    pad = tmp_path / "tekst.txt"
    pad.write_text(tekst, encoding="utf-8")
    via_console = subprocess.run([str(console), str(pad)], capture_output=True, text=True,
                                 cwd=str(tmp_path), timeout=AANROEP_TIMEOUT)
    via_script = subprocess.run([sys.executable, str(LINTER), str(pad)], capture_output=True,
                                text=True, cwd=str(tmp_path), timeout=AANROEP_TIMEOUT)
    assert via_console.returncode == via_script.returncode == verwacht
