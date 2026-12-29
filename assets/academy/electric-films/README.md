# Bilingual electrical films — revision 1

## Audit of existing material

The seven old pairs under `assets/academy/films/current-{1..4}-{en,ru}.mp4` and `ohm-{1..3}-{en,ru}.mp4` were downloaded from the main-branch snapshot and inspected with ffprobe. All fourteen were 1080 × 1080 H.264, 18 seconds. All seven RU assets had AAC; all seven EN assets had **no audio stream**. The original renderer sources were reviewed alongside the lab scripts. The original media are retained so older links remain valid, but the electricity lesson players now reference the new media. No claims about old or new spoken-word accuracy are made without listening.

## Scope

14 bilingual thematic films, 50 slide pairs, 28 MP4s, 1,578 seconds of combined viewing time:

- First circuit lessons: charge, battery/load, wiring, conventional current.
- Schematics, voltage, resistance, Ohm's law, independent practice, power and energy.
- Components: resistors, potentiometers, conductors, batteries, fuses and meters (the existing 18 interactive experiments remain available).
- Heating in conductors, magnetic field and air-core turns, RL coil changeover.

The electrical foundation is the scope. Existing advanced optional AC/three-phase, RC, core/relay/transformer/motor stations are preserved; this revision does not introduce motor instruction or claim to cover every advanced station.

## Sources and review status

`decks.json` is the single source for localized slide titles, scripts, formulas, diagram types, captions and chapter lengths. Both languages use the same visual concepts and numbers. Numerical examples are checked in `check-examples.mjs` through the Electronics Engine; the existing physics and component test suites remain unchanged. Slides use an original square layout aligned with the previous VERAQIS palette; formulas are displayed separately from spoken-out numbers and units. The MP4s use separate language-specific speech recordings with no background music. Caption timings follow the slide boundaries.

`check.py` checks both language files, H.264/AAC tracks, exact slide durations, transcript/caption consistency, poster and audible-energy presence on each slide. All 28 passed. It does **not** demonstrate correct phonemes, word order, stress, or naturalness. Neither recorded-language version has been manually listened through in this environment, which cannot receive playable audio for inspection. Pronunciation review remains **pending** in the player and media manifest. Do not mark it complete until a fluent reviewer has listened to each entire clip against the script and corrected any differences.

## Reproduction and delivery

- `python render.py --slides ./frames --audio ./narration --out ./media` (Pillow, ffmpeg, DejaVu Sans fonts). Provide the recorded mono audio named `<lesson>-<lang>.m4a`; no silent substitute is produced.
- `python check.py` validates encoded media; `node check-examples.mjs` validates numerical examples.
- `film.js` mounts the same player on all relevant pages; it exposes chapter seeking and complete visible scripts. It does not change the laboratory equations or progress logic.
- `media.json` describes the currently packaged films. A missing track is reported explicitly instead of being silently presented as a finished narration.

Recorded speech source and continuation files are private production intermediates and not committed. The exported MP4, captions and posters are public project assets.
