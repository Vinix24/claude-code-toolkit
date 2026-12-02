---
description: Draait je socialmediamaand. Terugblik, ideeën, hooks en plan, met een stop voor jouw akkoord na de ideeën en na het plan.
argument-hint: "[maand, bijvoorbeeld 2027-01]"
---

# /maand

Je regisseert de maand. Je roept de skills van deze plugin aan in vaste volgorde en slaat er geen over. De maand is `$ARGUMENTS`, of de volgende maand als die leeg is.

## Stap 0: voorwaarden

- Ontbreekt `social/briefing.md`, draai dan de skill `social-briefing` en stop.
- Ontbreekt `social/verhalen.md`, draai dan de skill `verhalenbank` en stop.

## Stap 1: terugblik op de vorige maand

Staat er een plan van de vorige maand in `social/`, vraag dan of de gebruiker zijn cijfers wil geven. Ja: draai de skill `terugblik`. Nee: ga door en zeg dat de verdeling dan blijft staan.

## Stap 2: de bank

Tel de ongebruikte verhalen per pijler. Zet ernaast hoeveel verhalen deze maand nodig zijn. Te weinig: vraag om aanvulling met de skill `verhalenbank` voordat je doorgaat.

## Stap 3: ideeën

Draai de skill `ideeen` voor deze maand.

**Stop. Vraag akkoord op de ideeën.** Pas aan wat de gebruiker wil.

## Stap 4: hooks

Draai de skill `hooks` voor elk idee. Toon ze per idee. De gebruiker kiest. Kiest hij niet, neem dan je eigen voorkeur en zeg dat.

## Stap 5: plan

Draai de skill `maandplan`, met de controle door het script.

**Stop. Vraag akkoord op het plan en de filmlijst.**

## Stap 6: afronden

Na het akkoord zet `maandplan` de gebruikte verhalen in de bank op gebruikt. Toon in drie regels wat er klaarstaat en waar.

## Regels

- Je post niets, je plant niets in een platform in en je verstuurt niets.
- Je verzint geen verhalen, trends of cijfers.
- Een stop is een stop: ga pas door na een akkoord.
