# Plak-prompt: opnames naar tekst

Open Claude Code in de map waar je video's staan en plak dit. Het werkt in de terminal en op het tabblad Code van de Claude-app, op Windows en Mac. In een gewoon chatvenster werkt het niet, want daar kan Claude niet bij de bestanden op je computer.

```
Schrijf alle video's en geluidsopnames in deze map uit tot tekst, op mijn eigen computer. Gebruik het gratis programma faster-whisper met het model turbo en installeer wat je nodig hebt met uv.

Laat me eerst de lijst met opnames en de totale duur zien en wacht op mijn akkoord.

Maak per opname één tekstbestand met tijden erbij, in de map transcripten. Sla over wat al klaar is, zodat ik later nieuwe video's kan toevoegen. Lees de teksten zelf pas als ik dat zeg.
```

## Waarom die regels erin staan

| Regel | Waarom |
|---|---|
| "op mijn eigen computer" | Anders kan Claude een dienst kiezen waar je het geluid naartoe stuurt |
| "eerst de lijst" | Je ziet welke klantgesprekken ertussen zitten en haalt die eruit |
| "sla over wat al klaar is" | Een map met vijftig trainingen loopt een keer vast. Dan begin je niet opnieuw |
| "lees de teksten pas als ik dat zeg" | Het uitschrijven blijft op je computer. Zodra Claude een tekst leest, gaat die tekst naar Claude |

Getest op 17 december 2026 in een schone Claude Code-sessie op een Mac, met een video van tien minuten en een korte Nederlandse opname. In die test stond er aan het eind van de lange video één verzonnen zin ("Thank you."). Claude meldde dat zelf. Namen en vaktermen blijven de zwakke plek, dus lees na.

Wil je liever dat het elke keer hetzelfde gaat? Dan is er [de skill](README.md).
