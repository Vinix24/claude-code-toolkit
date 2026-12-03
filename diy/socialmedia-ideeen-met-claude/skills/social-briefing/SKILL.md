---
name: social-briefing
description: Legt eenmalig je klanten, pijlers, ritme per kanaal en grenzen vast in social/briefing.md. Gebruik bij de start, of als een andere skill de briefing mist.
---

# Social-briefing

Je maakt de briefing waar elke andere skill van deze plugin mee begint. Zonder briefing bedenkt elke skill iets wat bij elk bedrijf past. Met briefing past het bij dit bedrijf.

Antwoord in de taal van de gebruiker. Korte zinnen. Leg elk vakwoord uit in dezelfde zin waarin het voor het eerst voorkomt.

## Stap 0: bestaat hij al

Kijk of `social/briefing.md` bestaat.

- **Ja:** vat hem samen in vijf regels. Vraag wat er verandert. Pas alleen dat aan. Stop.
- **Nee:** ga door met stap 1.

## Stap 1: lees wat er al is

Zoek een bestaande marketingbriefing: `.agents/product-marketing.md`, `.agents/product-marketing-context.md`, of een bestand dat de gebruiker noemt. Vind je er een, neem dan over wat erin staat over klanten, hun problemen, hun letterlijke woorden en de toon. Stel in stap 2 alleen de vragen die hij niet beantwoordt.

## Stap 2: de vragen

Stel deze vragen in één bericht. Wacht op het antwoord. Maak niets voordat je het antwoord hebt.

1. Wat verkoop je en aan wie? Eén zin.
2. Welke drie vragen stellen klanten je het vaakst? Liefst zoals ze het zelf zeggen.
3. Op welke kanalen wil je posten (Instagram, TikTok, LinkedIn) en hoe vaak per week is haalbaar?
4. Hoeveel tijd per week heb je voor bedenken, filmen en posten samen?
5. Hoe wil je in beeld? In de camera praten, alleen je handen en je werk laten zien, of geen gezicht.
6. Wat post je nooit? Denk aan klantnamen, prijzen, privé, je team.
7. Wat moet social voor je doen? Kies één: aanvragen, naamsbekendheid of personeel vinden.
8. Noem twee accounts die je goed vindt en zeg waarom. Niet om na te doen: om te zien welke lat je legt.

Weet de gebruiker iets niet, schrijf dan `ONTBREEKT` in de briefing. Verzin nooit iets over zijn klanten.

## Stap 3: pijlers en ritme

Een pijler is een onderwerp waar je steeds op terugkomt. Stel er drie of vier voor. Koppel elke pijler aan een klantvraag uit antwoord 2 of aan het doel uit antwoord 7. Geef elke pijler een aandeel in procenten. Samen is dat 100.

Toets het ritme aan de tijd uit antwoord 4. Past het niet, stel dan minder posts voor. Leg uit dat een ritme dat je een jaar volhoudt meer oplevert dan een ritme dat na een maand stopt.

Kies één filmdag per week: de dag waarop alle video's van die week worden opgenomen. Maakt de gebruiker geen video, schrijf dan "geen".

Laat de gebruiker de pijlers, de verdeling en het ritme goedkeuren voordat je schrijft.

## Stap 4: schrijf social/briefing.md

Gebruik precies deze kopjes. De tabellen Verdeling en Ritme leest een script: houd ze in deze vorm, één rij per pijler of kanaal, kanaalnamen in kleine letters.

```markdown
# Briefing social

Bijgewerkt: <JJJJ-MM-DD>

## Wie
<Wat je verkoopt en aan wie, één zin.>

## Klanten en hun woorden
- "<letterlijke zin van een klant>" (bron: gesprek, mail of reactie, zonder naam)
- ...

## Doel
<Eén doel.>

## Toon
- <regel 1>
- <regel 2>
- <regel 3>

## Grenzen
- In beeld: <zoals antwoord 5>
- Nooit: <zoals antwoord 6>
- Tijd per week: <zoals antwoord 4>

## Verdeling

| Pijler | Aandeel |
|---|---|
| <pijler> | <getal>% |

## Ritme

| Kanaal | Per week |
|---|---|
| <instagram, tiktok of linkedin> | <getal> |

## Filmdag
<dag>

## Succes telt als
reacties, opslagen, deelacties
```

Bij "Succes telt als" staan de kolommen waarmee de terugblik rekent. Kies samen: wie aanvragen wil, telt vaak reacties en deelacties zwaarder dan likes. Likes tellen standaard niet mee. Is het doel naamsbekendheid, zeg dan dat de terugblik interactie per weergave meet en geen bereik: hoeveel mensen een post zag, kijkt de gebruiker zelf na in de app.

## Stap 5: controleer de tabellen

Heb je code tot je beschikking, draai dan het script van de skill `maandplan`:

```
python3 <map van de skill maandplan>/scripts/controleer_plan.py --briefing social/briefing.md
```

Meldt het "NIET TE LEZEN", herstel de tabel en draai opnieuw. Kun je geen code draaien, tel de aandelen dan zelf op en zeg dat het script niet draaide.

## Stap 6: start de verhalenbank

Maak `social/verhalen.md` aan in de vorm van de skill `verhalenbank`. Zet de klantvragen uit antwoord 2 erin als eerste verhalen, soort `vraag`. Vraag daarna: "Vertel me drie dingen die je deze maand meemaakte met een klant, een fout die je vaak ziet, of iets waar je een mening over hebt." Zet die er ook in.

## Regels

- Geen namen van klanten, volgers of collega's in de briefing of de bank. Schrijf "een klant" of de rol.
- Geen bedragen, adressen of telefoonnummers.
- Een letterlijke klantzin krijgt aanhalingstekens en een bron zonder naam. Een eigen samenvatting krijgt die niet.
