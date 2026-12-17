# opnames-naar-tekst

**Nederlands, kort.** Je hebt een map met trainingen, webinars of video's. Deze skill schrijft ze allemaal uit, op je eigen computer en gratis. Je ziet eerst de lijst en haalt eruit wat er niet in hoort. Daarna krijg je per opname één tekstbestand met tijden erbij. Zet je er later een nieuwe video bij, dan doet hij alleen die. Het werkt op Windows en Mac.

**Wil je het zonder skill?** Eén prompt is genoeg: [`PLAK-PROMPT.md`](PLAK-PROMPT.md).

## Zo begin je

Je hebt Claude Code nodig, in de terminal of op het tabblad Code van de Claude-app.

```
/plugin marketplace add Vinix24/claude-code-toolkit
/plugin install opnames-naar-tekst@claude-code-toolkit
```

Open Claude Code in de map met je video's en zeg: "schrijf al mijn video's uit". Claude installeert wat er ontbreekt en vraagt dat eerst.

## Wat er op je computer blijft

| Stap | Waar |
|---|---|
| Je video en het geluid | Blijven op je computer |
| Het uitschrijven | Op je computer, met het open spraakmodel Whisper |
| De tekst | Blijft op je computer tot je Claude een transcript laat lezen. Dan gaat die tekst naar Claude |

Daarom vraagt de skill eerst welke opnames eruit moeten en daarna welke teksten Claude mag lezen. In een map met trainingen zit vaak ook een gesprek met een klant.

## Hoe lang het duurt

Dezelfde video van tien minuten, gemeten op 17 december 2026 op een Mac mini met M4 die tegelijk zwaar belast was:

| Model | Waarop | Tijd |
|---|---|---|
| `turbo` (standaard) | grafische chip van de Mac | 1 minuut |
| `turbo` | alleen de processor | 3 minuten en 44 seconden |
| `small` | alleen de processor | 1 minuut en 15 seconden |

Op Windows draait het op de processor. Reken op een gewone kantoorlaptop op meer dan in deze tabel. Het script meldt na elke opname hoe lang het nog duurt. De eerste keer downloadt het een spraakmodel van ongeveer 1,6 GB.

## Los te gebruiken

Het script werkt ook zonder Claude. Je hebt alleen [uv](https://docs.astral.sh/uv/getting-started/installation/) nodig.

```
uv run opnames_naar_tekst.py "Mijn trainingen" --lijst
uv run opnames_naar_tekst.py "Mijn trainingen" --zonder "klanten"
```

| Optie | Wat het doet |
|---|---|
| `--lijst` | Toont wat er ligt en hoe lang het duurt. Schrijft niets |
| `--zonder "naam"` | Slaat een map, bestand of patroon over. Mag vaker |
| `--taal nl` | Zet de taal vast. Anders herkent het model de taal per opname |
| `--model small` | Sneller, met meer fouten in namen en vaktermen |
| `--uitvoer "map"` | Zet de teksten ergens anders neer |
| `--opnieuw` | Schrijft ook uit wat al klaar is |

## Wat het niet doet

- Het scheidt geen sprekers en haalt geen namen weg.
- Het leest geen tekst die alleen in beeld staat, zoals slides.
- Het controleert de tekst niet. Namen en vaktermen zijn de zwakke plek. Bij stilte kan het model een korte zin verzinnen, zoals "Thank you." aan het eind. Lees dus na voordat je iets deelt.
- Een gekochte cursus van een ander wordt hiermee geen eigen materiaal.

Wil je gesprekken en vergaderingen uitschrijven terwijl ze lopen? Daarvoor is [OnCue](https://github.com/Vinix24/OnCue), een notulist die op je eigen computer draait.

Kwam je hier via een post waarin iemand iets weggeeft als je reageert? Met [`reverse-engineer`](../reverse-engineer/) zoek je van elke post uit wat erachter zit en hoe je het zelf maakt.

## Getest

De tests draaien bij elke wijziging op Windows en macOS. Ze zetten een echte opname in een video en schrijven die uit. De snelheid op Windows-laptops is niet gemeten. Een videokaart van NVIDIA (`--apparaat cuda`) en Windows op een ARM-processor zijn niet getest.

## License

MIT. See [`LICENSE`](../LICENSE).
