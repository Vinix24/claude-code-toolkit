---
name: maandplan
description: Zet je ideeën in een maandkalender volgens je ritme en pijlerverdeling, met één filmdag per week, en laat een script het plan controleren. Gebruik bij "maandplan" of "planning".
---

# Maandplan

Plannen is een rekensom: zoveel posts per kanaal per week, zoveel per pijler. Een model telt daarbij makkelijk verkeerd. Daarom maak jij het plan en controleert een script het, voordat de gebruiker het ziet.

Antwoord in de taal van de gebruiker. Lees `social/briefing.md` en `social/ideeen-<JJJJ-MM>.md`. Ontbreekt een van de twee, zeg welke skill eerst moet: `social-briefing` of `ideeen`.

## Stap 1: de slots

Een slot is een plek in de kalender: een datum en een kanaal. Maak per week van de maand per kanaal zoveel slots als de tabel Ritme zegt. Spreid ze over de werkdagen. Een week die maar deels in de maand valt, krijgt naar verhouding minder.

## Stap 2: vullen

1. Reken per pijler uit hoeveel posts er moeten komen: aandeel uit Verdeling keer het totaal, afgerond.
2. Zet de ideeën in de slots. Hetzelfde verhaal mag op meer kanalen. Op één kanaal staat het hooguit één keer per maand.
3. Geef elke video een filmdag: de filmdag uit de briefing, in dezelfde week of de week ervoor. Nooit na de postdatum.

## Stap 3: wegschrijven

Schrijf `social/maandplan-<JJJJ-MM>.csv` met puntkomma's en precies deze kolommen:

```
datum;kanaal;format;pijler;verhaal;idee;hooktype;hook;filmdag
```

- `datum` en `filmdag` als JJJJ-MM-DD. `filmdag` leeg bij een post zonder video.
- `kanaal` zoals in de tabel Ritme. `pijler` zoals in de tabel Verdeling.
- `format`: `reel`, `carrousel` of `post`.
- `verhaal`: het id uit de bank, zoals V012.
- `idee`: de kern in één zin. `hook`: de gekozen opening. `hooktype`: het mechanisme uit de skill `hooks`.

Puntkomma's, omdat Excel in Nederland een CSV met komma's in één kolom zet. Google Sheets leest beide.

## Stap 4: controleren

```
python3 <map van deze skill>/scripts/controleer_plan.py social/maandplan-<JJJJ-MM>.csv --briefing social/briefing.md
```

Bij een FOUT: herstel het plan en draai opnieuw, tot het script "Plan klopt met de briefing" meldt. Toon pas dan het plan.

Kun je geen code draaien, zoals in een chat zonder code-omgeving, tel dan zelf per pijler en per kanaal per week. Toon die telling naast het doel. Zeg erbij: "niet door het script gecontroleerd".

## Stap 5: voorleggen

Toon:

1. De uitslag van het script.
2. Het plan als tabel, per week.
3. **De filmlijst per filmdag:** alle shots van die dag bij elkaar, gegroepeerd per locatie, zodat de gebruiker in één keer filmt.

Vraag om akkoord. Pas aan wat de gebruiker wil en controleer opnieuw.

## Stap 6: na het akkoord

Zet in `social/verhalen.md` bij elk gebruikt verhaal de datum en het kanaal in de kolom Gebruikt. Zeg dat het plan in de eigen planningstool of spreadsheet kan: importeer de CSV.

Jij post niets en plant niets in een platform in.
