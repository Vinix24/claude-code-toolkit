"""Tests voor skills/maandplan/scripts/controleer_plan.py.

Draaien: python3 -m unittest discover -s tests
"""

import importlib.util
import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "skills" / "maandplan" / "scripts" / "controleer_plan.py"
spec = importlib.util.spec_from_file_location("controleer_plan", SCRIPT)
cp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cp)

BRIEFING = """# Briefing

## Verdeling

| Pijler | Aandeel |
|---|---|
| Klantvragen | 50% |
| Werkplaats | 50% |

## Ritme

| Kanaal | Per week |
|---|---|
| instagram | 1 |
| linkedin | 1 |

## Filmdag

Dinsdag
"""

KOP = "datum;kanaal;format;pijler;verhaal;idee;hooktype;hook;filmdag"


def goed_plan() -> list[str]:
    """Februari 2027 begint op maandag en heeft vier hele weken."""
    regels = [KOP]
    maandagen = ["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22"]
    woensdagen = ["2027-02-03", "2027-02-10", "2027-02-17", "2027-02-24"]
    for i, (ma, wo) in enumerate(zip(maandagen, woensdagen)):
        pijler = "Klantvragen" if i % 2 == 0 else "Werkplaats"
        regels.append(f"{wo};instagram;reel;{pijler};V{i + 1:03d};Idee {i};uitkomst eerst;Hook {i};{ma}")
        regels.append(f"{wo};linkedin;post;{pijler};V{i + 1:03d};Idee {i};klantzin;Hook {i};")
    return regels


class ControleerPlan(unittest.TestCase):
    def setUp(self):
        self.map = Path(tempfile.mkdtemp())
        self.briefing = self.map / "briefing.md"
        self.briefing.write_text(BRIEFING, encoding="utf-8")

    def draai(self, regels: list[str], *extra: str) -> tuple[int, str]:
        plan = self.map / "plan.csv"
        plan.write_text("\n".join(regels) + "\n", encoding="utf-8")
        uit = io.StringIO()
        with redirect_stdout(uit):
            code = cp.main([str(plan), "--briefing", str(self.briefing), *extra])
        return code, uit.getvalue()

    def test_goed_plan_klopt(self):
        code, uit = self.draai(goed_plan())
        self.assertEqual(code, 0, uit)
        self.assertIn("Plan klopt", uit)

    def test_alleen_briefing(self):
        uit = io.StringIO()
        with redirect_stdout(uit):
            code = cp.main(["--briefing", str(self.briefing)])
        self.assertEqual(code, 0)
        self.assertIn("klantvragen 50%", uit.getvalue())

    def test_verdeling_die_niet_optelt_tot_100(self):
        self.briefing.write_text(BRIEFING.replace("| Werkplaats | 50% |", "| Werkplaats | 30% |"), encoding="utf-8")
        code, uit = self.draai(goed_plan())
        self.assertEqual(code, 2)
        self.assertIn("80%", uit)

    def test_te_weinig_posts_in_een_hele_week(self):
        regels = goed_plan()
        del regels[1]  # instagram in week 1
        code, uit = self.draai(regels)
        self.assertEqual(code, 1)
        self.assertIn("Ritme instagram, week 5", uit)

    def test_zelfde_verhaal_twee_keer_op_een_kanaal(self):
        regels = goed_plan()
        regels[3] = regels[3].replace("V002", "V001")
        code, uit = self.draai(regels)
        self.assertEqual(code, 1)
        self.assertIn("Verhaal V001 staat 2 keer op instagram", uit)

    def test_zelfde_verhaal_op_twee_kanalen_mag(self):
        code, uit = self.draai(goed_plan())
        self.assertNotIn("Verhaal V001", uit)
        self.assertEqual(code, 0)

    def test_video_zonder_filmdag(self):
        regels = goed_plan()
        regels[1] = regels[1].rsplit(";", 1)[0] + ";"
        code, uit = self.draai(regels)
        self.assertEqual(code, 1)
        self.assertIn("video zonder geldige filmdag", uit)

    def test_filmdag_na_postdatum(self):
        regels = goed_plan()
        regels[1] = regels[1].rsplit(";", 1)[0] + ";2027-02-05"
        code, uit = self.draai(regels)
        self.assertEqual(code, 1)
        self.assertIn("ligt na de postdatum", uit)

    def test_onbekende_pijler_en_kanaal(self):
        regels = goed_plan()
        regels.append("2027-02-26;tiktok;reel;Memes;V009;Idee;klantzin;Hook;2027-02-23")
        code, uit = self.draai(regels)
        self.assertEqual(code, 1)
        self.assertIn("kanaal 'tiktok' staat niet in Ritme", uit)
        self.assertIn("pijler 'Memes' staat niet in Verdeling", uit)

    def test_scheve_verdeling(self):
        regels = [r.replace("Werkplaats", "Klantvragen") for r in goed_plan()]
        code, uit = self.draai(regels)
        self.assertEqual(code, 1)
        self.assertIn("Verdeling werkplaats: 0 posts, doel 4", uit)

    def test_lege_hook(self):
        regels = goed_plan()
        delen = regels[2].split(";")
        delen[7] = ""
        regels[2] = ";".join(delen)
        code, uit = self.draai(regels)
        self.assertEqual(code, 1)
        self.assertIn("'hook' is leeg", uit)

    def test_komma_als_scheiding(self):
        regels = [r.replace(";", ",") for r in goed_plan()]
        code, uit = self.draai(regels)
        self.assertEqual(code, 0, uit)

    def test_gebroken_week_mag_minder(self):
        """Maart 2027 begint op maandag 1 maart en eindigt op woensdag 31 maart: die laatste week is gebroken."""
        regels = [KOP]
        weken = [("2027-03-01", "2027-03-03"), ("2027-03-08", "2027-03-10"),
                 ("2027-03-15", "2027-03-17"), ("2027-03-22", "2027-03-24")]
        for i, (ma, wo) in enumerate(weken):
            pijler = "Klantvragen" if i % 2 == 0 else "Werkplaats"
            regels.append(f"{wo};instagram;reel;{pijler};V{i + 1:03d};Idee;klantzin;Hook;{ma}")
            regels.append(f"{wo};linkedin;post;{pijler};V{i + 1:03d};Idee;klantzin;Hook;")
        code, uit = self.draai(regels)
        self.assertEqual(code, 0, uit)

    def test_ontbrekende_kolom(self):
        regels = [r.rsplit(";", 1)[0] for r in goed_plan()]
        code, uit = self.draai(regels)
        self.assertEqual(code, 2)
        self.assertIn("filmdag", uit)


if __name__ == "__main__":
    unittest.main()
