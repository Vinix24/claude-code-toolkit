---
name: terugblik
description: Rekent na een maand met code uit welke pijlers, formats en hooks werkten, op je export of een tabel die je invult. Gebruik bij "terugblik", "wat werkte" of "cijfers".
---

# Terugblik

Je rekent uit wat werkte, met een script en een vaste regel. Je leest de cijfers niet en je schat ze niet: een model dat een tabel leest, ziet verbanden die er niet zijn. Ook het koppelen van een getal aan een pijler doet het script, niet jij.

Antwoord in de taal van de gebruiker. Lees `social/briefing.md` en kijk of het plan van die maand er is: `social/maandplan-<JJJJ-MM>.csv`. Zonder plan kan het script niets koppelen. Vraag dan welke maand het was en welk planbestand erbij hoort.

## Stap 1: de cijfers

Vraag de gebruiker om zijn cijfers per post. Twee manieren:

- **Een export.** LinkedIn heeft een knop Export bij je analytics. Voor de prestaties per post: klik eerst op Load more, anders staan alleen je vijf laatste posts in de export. Ook TikTok en Instagram tonen cijfers per post. Of je ze kunt downloaden, verschilt per account. Kijk in de app zelf.
- **Zelf invullen.** Per post vier getallen: weergaven, reacties, opslagen en deelacties. Geef hem deze kop om in te vullen:

```
datum;kanaal;weergaven;reacties;opslagen;deelacties
```

Wat welk getal is:

| Kolom | Wat het is | Op LinkedIn heet het |
|---|---|---|
| weergaven | Hoe vaak de post werd getoond | Impressions (impressies) |
| reacties | Geschreven reacties, geen likes | Comments. Let op: LinkedIn noemt likes "Reactions". Die tellen hier niet |
| opslagen | Hoe vaak iemand de post bewaarde | Saves |
| deelacties | Hoe vaak iemand de post deelde | Reposts |

Lees nooit getallen uit je geheugen en vul nooit een gat zelf in. Ontbreekt een getal, laat de cel dan leeg. Het script slaat die post over en meldt hem. Een lege cel is geen nul.

## Stap 2: omzetten

Zet de export of de tabel om naar `social/cijfers-<JJJJ-MM>.csv` met precies de kop uit stap 1. Datums als JJJJ-MM-DD, kanaalnamen zoals in de tabel Ritme van de briefing. Meer niet: format, pijler, hooktype en verhaal zoekt het script zelf op in het plan.

Toon de eerste vijf rijen en het aantal rijen naast het aantal posts in het plan. Vraag "Kloppen deze?" voordat je rekent.

## Stap 3: genoeg posts?

Tel in het plan het aantal verschillende verhalen per pijler. Heeft een pijler er minder dan drie, dan geeft het script daar "te weinig". Wie één of twee keer per week post, haalt dat in een maand zelden. Stel dan voor de cijfers van twee of drie maanden in één bestand te zetten. Doe hetzelfde met de plannen van die maanden. Het script rekent dan over de hele periode.

## Stap 4: rekenen

Neem de kolommen uit "Succes telt als" in de briefing. Draai:

```
python3 <map van deze skill>/scripts/terugblik.py social/cijfers-<JJJJ-MM>.csv --plan social/maandplan-<JJJJ-MM>.csv --telt <kolommen> --briefing social/briefing.md --vorige social/terugblik-<vorige maand>.json --uit social/terugblik-<JJJJ-MM>.json
```

Laat `--vorige` weg in de eerste maand. Bij meer maanden samen: zet de plannen eerst in één bestand. Zet de uitvoer in `social/terugblik-<JJJJ-MM>.md`.

Meldt het script rijen die niet in het plan staan of een lege cel hebben, laat die dan aan de gebruiker zien. Vraag welke post het was en draai opnieuw.

Kun je geen code draaien, zeg dan dat de uitkomst niet gecontroleerd is. Laat per post de berekening zien in plaats van alleen de uitkomst.

## Stap 5: voorleggen

1. **De regel eerst.** Die staat bovenaan de uitvoer van het script. Laat hem staan.
2. **De tabellen** uit het script, ongewijzigd.
3. **Vermoedens over het waarom.** Alleen bij een groep met "meer" of "minder". Kijk naar de posts in die groep: hun hooks, hun onderwerp. Schrijf elke verklaring als vermoeden: "Mogelijk komt dit door ...". Nooit als feit.
4. **Het voorstel voor de verdeling** komt alleen uit het script. Het schuift pas als twee maanden dezelfde kant op wijzen. Hooguit tien procentpunt per maand. In de kolom Reden staat op hoeveel verhalen het rust: drie of vier is weinig, zeg dat erbij.

De gebruiker beslist. Na zijn akkoord pas je de tabel Verdeling in de briefing aan en zet je de datum bij Bijgewerkt.

## Wat de terugblik niet zegt

Zeg dit erbij, in één of twee zinnen: de cijfers laten zien wat samenging, niet waarom. Eén maand met weinig posts is een vermoeden. Of een opening mensen vasthoudt, zie je aan de kijkduur in de app, niet aan deze score. En hoeveel aanvragen een post opleverde, staat er ook niet in: dat noteert de gebruiker zelf.
