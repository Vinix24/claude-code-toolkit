"""Tests voor skills/terugblik/scripts/terugblik.py.

Draaien: python3 -m unittest discover -s tests
"""

import importlib.util
import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "skills" / "terugblik" / "scripts" / "terugblik.py"
spec = importlib.util.spec_from_file_location("terugblik", SCRIPT)
tb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tb)

BRIEFING = """# Briefing

## Verdeling

| Pijler | Aandeel |
|---|---|
| Klantvragen | 40% |
| Werkplaats | 30% |
| Mening | 30% |
"""

KOP = "datum;kanaal;format;pijler;hooktype;weergaven;reacties;opslagen;deelacties"


def cijfers() -> list[str]:
    """Twee kanalen met een heel ander niveau. Klantvragen doen het op beide kanalen beter."""
    r = [KOP]
    # TikTok: veel weergaven, lage score per 1.000.
    r += [
        "2027-01-04;tiktok;reel;klantvragen;klantzin;10.000;20;30;10",  # 6,0
        "2027-01-06;tiktok;reel;klantvragen;klantzin;8.000;16;20;12",   # 6,0
        "2027-01-11;tiktok;reel;werkplaats;uitkomst eerst;12.000;10;10;4",  # 2,0
        "2027-01-13;tiktok;reel;mening;fout;9.000;12;10;5",            # 3,0
        "2027-01-18;tiktok;reel;werkplaats;uitkomst eerst;11.000;11;8;3",  # 2,0
    ]
    # LinkedIn: weinig weergaven, hoge score per 1.000.
    r += [
        "2027-01-05;linkedin;post;klantvragen;klantzin;1.000;30;5;5",   # 40
        "2027-01-12;linkedin;post;mening;fout;1.200;24;6;6",           # 30
        "2027-01-19;linkedin;post;werkplaats;uitkomst eerst;900;9;3;6",  # 20
        "2027-01-26;linkedin;post;klantvragen;klantzin;1.100;33;6;5",  # 40
    ]
    return r


class Terugblik(unittest.TestCase):
    def setUp(self):
        self.map = Path(tempfile.mkdtemp())
        self.briefing = self.map / "briefing.md"
        self.briefing.write_text(BRIEFING, encoding="utf-8")

    def schrijf(self, regels: list[str]) -> Path:
        pad = self.map / "cijfers.csv"
        pad.write_text("\n".join(regels) + "\n", encoding="utf-8")
        return pad

    def draai(self, *args: str) -> tuple[int, str]:
        uit = io.StringIO()
        with redirect_stdout(uit):
            code = tb.main(list(args))
        return code, uit.getvalue()

    def test_regel_staat_boven_de_uitkomst(self):
        code, uit = self.draai(str(self.schrijf(cijfers())))
        self.assertEqual(code, 0)
        self.assertLess(uit.index("De regel"), uit.index("## Per kanaal"))

    def test_kanaal_wordt_eerst_gelijkgetrokken(self):
        """Zonder gelijktrekken zou LinkedIn alles winnen. Met: klantvragen wint op beide kanalen."""
        pad = self.schrijf(cijfers())
        code, _ = self.draai(str(pad), "--uit", str(self.map / "uit.json"))
        uitkomst = json.loads((self.map / "uit.json").read_text(encoding="utf-8"))
        pijler = uitkomst["uitkomst"]["groepen"]["pijler"]
        self.assertEqual(pijler["klantvragen"]["oordeel"], "meer")
        self.assertEqual(pijler["werkplaats"]["oordeel"], "minder")
        self.assertEqual(pijler["mening"]["oordeel"], "te weinig")

    def test_kanaal_met_te_weinig_posts_telt_niet_mee(self):
        regels = cijfers() + ["2027-01-20;instagram;reel;mening;fout;500;50;50;50"]
        code, uit = self.draai(str(self.schrijf(regels)))
        self.assertIn("| instagram | 1 |", uit)
        self.assertIn("nee, minder dan 3 posts", uit)

    def test_post_zonder_weergaven_telt_niet_mee(self):
        regels = cijfers() + ["2027-01-27;tiktok;reel;mening;fout;0;0;0;0"]
        code, uit = self.draai(str(self.schrijf(regels)))
        self.assertIn("Zonder weergaven en dus niet meegeteld: regel 11", uit)

    def test_eerste_maand_geen_schuif(self):
        code, uit = self.draai(str(self.schrijf(cijfers())), "--briefing", str(self.briefing))
        self.assertIn("Eén maand is een vermoeden", uit)
        self.assertIn("| klantvragen | 40% | 40% |", uit)

    def test_twee_maanden_zelfde_richting_schuift_hooguit_tien(self):
        vorige = self.map / "vorige.json"
        vorige.write_text(json.dumps({"oordeel_pijler": {"klantvragen": "meer", "werkplaats": "minder"}}), encoding="utf-8")
        code, uit = self.draai(str(self.schrijf(cijfers())), "--briefing", str(self.briefing), "--vorige", str(vorige))
        self.assertIn("| klantvragen | 40% | 50% | twee maanden boven de rest, deze maand op 4 posts |", uit)
        self.assertIn("| werkplaats | 30% | 20% | twee maanden onder de rest, deze maand op 3 posts |", uit)
        self.assertIn("| mening | 30% | 30% |", uit)

    def test_andere_richting_vorige_maand_schuift_niet(self):
        vorige = self.map / "vorige.json"
        vorige.write_text(json.dumps({"oordeel_pijler": {"klantvragen": "minder"}}), encoding="utf-8")
        code, uit = self.draai(str(self.schrijf(cijfers())), "--briefing", str(self.briefing), "--vorige", str(vorige))
        self.assertIn("| klantvragen | 40% | 40% |", uit)

    def test_voorstel_telt_op_tot_honderd(self):
        verdeling = {"a": 33.0, "b": 33.0, "c": 34.0}
        nu = {"a": {"oordeel": "meer"}, "b": {"oordeel": "gelijk"}, "c": {"oordeel": "gelijk"}}
        nieuw, _ = tb.voorstel(verdeling, nu, {"a": "meer"})
        self.assertEqual(sum(nieuw.values()), 100)
        self.assertEqual(nieuw["a"], 43)

    def test_telling_met_scheidingstekens(self):
        self.assertEqual(tb.telwaarde("1.234", "x"), 1234)
        self.assertEqual(tb.telwaarde("1,234", "x"), 1234)
        self.assertEqual(tb.telwaarde("1 234", "x"), 1234)
        self.assertIsNone(tb.telwaarde("", "x"))
        with self.assertRaises(tb.Leesfout):
            tb.telwaarde("12%", "x")

    def test_eigen_telkolommen(self):
        code, uit = self.draai(str(self.schrijf(cijfers())), "--telt", "reacties")
        self.assertEqual(code, 0)
        self.assertIn("Score per post = (reacties) / weergaven", uit)

    def test_zelfde_verhaal_op_twee_kanalen_telt_een_keer(self):
        """Drie posts, maar twee ervan zijn dezelfde video: met de kolom verhaal is dat te weinig."""
        kop = KOP.replace("hooktype;", "hooktype;verhaal;")
        r = [kop]
        r += [
            "2027-01-04;tiktok;reel;voor en na;klantzin;V001;10.000;60;0;0",
            "2027-01-05;tiktok;reel;werkplaats;fout;V002;10.000;20;0;0",
            "2027-01-06;tiktok;reel;werkplaats;fout;V003;10.000;20;0;0",
            "2027-01-07;tiktok;reel;werkplaats;fout;V004;10.000;20;0;0",
            "2027-01-04;instagram;reel;voor en na;klantzin;V001;1.000;30;0;0",
            "2027-01-05;instagram;reel;voor en na;klantzin;V005;1.000;30;0;0",
            "2027-01-06;instagram;reel;werkplaats;fout;V002;1.000;10;0;0",
            "2027-01-07;instagram;reel;werkplaats;fout;V003;1.000;10;0;0",
        ]
        pad = self.schrijf(r)
        code, uit = self.draai(str(pad), "--uit", str(self.map / "uit.json"))
        self.assertIn("Minder dan 3 verschillende verhalen", uit)
        pijler = json.loads((self.map / "uit.json").read_text(encoding="utf-8"))["uitkomst"]["groepen"]["pijler"]
        self.assertEqual(pijler["voor en na"]["posts"], 3)
        self.assertEqual(pijler["voor en na"]["verhalen"], 2)
        self.assertEqual(pijler["voor en na"]["oordeel"], "te weinig")
        self.assertEqual(pijler["werkplaats"]["verhalen"], 3)
        self.assertNotEqual(pijler["werkplaats"]["oordeel"], "te weinig")

    def test_zonder_verhaal_een_waarschuwing(self):
        code, uit = self.draai(str(self.schrijf(cijfers())))
        self.assertIn("Zonder kolom verhaal", uit)

    def test_lege_cel_telt_niet_als_nul(self):
        regels = cijfers() + ["2027-01-27;linkedin;post;mening;fout;1.000;;5;5"]
        code, uit = self.draai(str(self.schrijf(regels)))
        self.assertEqual(code, 0)
        self.assertIn("Een lege cel bij de weergaven of een telkolom, dus niet meegeteld: regel 11", uit)
        self.assertIn("| linkedin | 4 |", uit)

    def test_koppeling_met_plan(self):
        plan = self.map / "plan.csv"
        plan.write_text(
            "datum;kanaal;format;pijler;verhaal;idee;hooktype;hook;filmdag\n"
            "2027-01-04;tiktok;reel;Klantvragen;V001;Idee;klantzin;Hook;2027-01-02\n"
            "2027-01-06;tiktok;reel;Klantvragen;V002;Idee;klantzin;Hook;2027-01-02\n"
            "2027-01-11;tiktok;reel;Werkplaats;V003;Idee;uitkomst eerst;Hook;2027-01-09\n"
            "2027-01-13;tiktok;reel;Werkplaats;V004;Idee;uitkomst eerst;Hook;2027-01-09\n"
            "2027-01-13;tiktok;reel;Werkplaats;V005;Idee;fout;Hook;2027-01-09\n",
            encoding="utf-8",
        )
        cijfers_pad = self.schrijf([
            "datum;kanaal;weergaven;reacties;opslagen;deelacties",
            "2027-01-04;TikTok;10.000;20;30;10",
            "2027-01-06;tiktok;8.000;16;20;12",
            "2027-01-11;tiktok;12.000;10;10;4",
            "2027-01-13;tiktok;9.000;12;10;5",
            "2027-01-20;tiktok;9.000;12;10;5",
        ])
        code, uit = self.draai(str(cijfers_pad), "--plan", str(plan), "--uit", str(self.map / "uit.json"))
        self.assertEqual(code, 0, uit)
        self.assertIn("Meer dan één post in het plan op die datum en dat kanaal, dus niet meegeteld: regel 5", uit)
        self.assertIn("Niet in het plan gevonden op datum en kanaal, dus niet meegeteld: regel 6", uit)
        pijler = json.loads((self.map / "uit.json").read_text(encoding="utf-8"))["uitkomst"]["groepen"]["pijler"]
        self.assertEqual(pijler["klantvragen"]["posts"], 2)
        self.assertEqual(pijler["werkplaats"]["posts"], 1)

    def test_reden_noemt_het_aantal(self):
        vorige = self.map / "vorige.json"
        vorige.write_text(json.dumps({"oordeel_pijler": {"klantvragen": "meer"}}), encoding="utf-8")
        code, uit = self.draai(str(self.schrijf(cijfers())), "--briefing", str(self.briefing), "--vorige", str(vorige))
        self.assertIn("twee maanden boven de rest, deze maand op 4 posts", uit)

    def test_ontbrekende_kolom(self):
        regels = [r.rsplit(";", 1)[0] for r in cijfers()]
        code, uit = self.draai(str(self.schrijf(regels)))
        self.assertEqual(code, 2)
        self.assertIn("deelacties", uit)


if __name__ == "__main__":
    unittest.main()
