# Hoe laat je Claude bedenken wat je post op Instagram, TikTok en LinkedIn?

Een plugin en een plak-prompt die elke maand een postplan maken uit je eigen verhalen en de vragen van je klanten. Je krijgt reelideeën met een shotlist, drie hooks per idee, carrouselteksten, een kalender met één filmdag per week en een terugblik die met code uitrekent wat werkte. Je filmt, kiest en post zelf.

**De uitleg stap voor stap:** https://vincentvandeth.nl/blog/socialmedia-ideeen-met-claude

## Wat erin zit

| Bestand | Wat het is |
|---|---|
| `prompt.md` | De plak-prompt voor een project in Claude of ChatGPT. Geen installatie nodig |
| `skills/social-briefing/` | Eenmalig: klanten, pijlers, ritme per kanaal en grenzen in `social/briefing.md` |
| `skills/verhalenbank/` | Verhalen, klantvragen, DM's en reacties zonder namen en met telling, plus conceptantwoorden |
| `skills/ideeen/` | Van verhaal naar reel met shotlist, carrousel met slideteksten of LinkedIn-invalshoek |
| `skills/hooks/` | Drie openingen per idee, elk met een ander mechanisme, getoetst op waar, kort, concreet en passend |
| `skills/maandplan/` | De kalender als CSV, met een script dat ritme, verdeling en filmdagen controleert |
| `skills/terugblik/` | Een script dat je cijfers zelf aan het plan koppelt en per pijler, format en hooktype uitrekent wat werkte, met de regel erboven |
| `commands/maand.md` | De opdracht `/maand`: alles op volgorde, met twee stops voor je akkoord |
| `tests/` | Tests voor de twee scripts |

## Zo gebruik je het

**Alleen de chat:** maak een project in Claude of ChatGPT en plak `prompt.md` als eerste bericht.

**Claude Code:** installeer de plugin.

```
/plugin marketplace add Vinix24/claude-code-toolkit
/plugin install socialmedia-maand@claude-code-toolkit
```

Begin in een lege map voor je social media met de skill `social-briefing`. Daarna elke maand `/socialmedia-maand:maand 2027-01`.

**De Claude-app:** gebruik de plak-prompt in een project. De plugin heb ik alleen in Claude Code getest. In de app is hij niet getest, ook niet of de bestanden in `social/` een volgend gesprek halen.

**Python:** de twee scripts hebben Python 3 nodig. Op Windows heet het vaak `python` of `py`. Zonder Python telt Claude zelf en zegt hij erbij dat het script niet draaide.

Voor de LinkedIn-tekst in je eigen stem: de plugin `linkedin-redactie` in dezelfde toolkit.

Zie je zo'n post vaker? Pluis hem zelf uit met de skill [reverse-engineer](../../reverse-engineer/) in deze toolkit. Die doet wat hier gebeurde: hij kiest de vorm en vindt het lastige stuk.

Zelf iets vergelijkbaars maken? De skill-creator van Claude helpt je een eigen skill op te zetten.

De scripts testen: `python3 -m unittest discover -s tests` vanuit deze map.

## Wat het niet doet

- Filmen, ontwerpen, posten of inplannen in een platform. Het levert tekst, een shotlist en een CSV.
- Trends zien of je cijfers ophalen. Jij brengt de trend mee en exporteert of typt je cijfers over.
- Muziekrechten beoordelen of bereik beloven. Het wijst je op de commerciële muziekbibliotheek van het platform; de keuze is van jou.

## Licentie

MIT, zoals de rest van de toolkit.
