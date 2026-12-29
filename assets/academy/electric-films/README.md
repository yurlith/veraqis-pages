# Bilingual electrical films — revision 3

## Audit of existing material

The seven old pairs under `assets/academy/films/current-{1..4}-{en,ru}.mp4` and `ohm-{1..3}-{en,ru}.mp4` were downloaded from the main-branch snapshot and inspected with ffprobe. All fourteen were 1080 × 1080 H.264, 18 seconds. All seven RU assets had AAC; all seven EN assets had **no audio stream**. The original renderer sources were reviewed alongside the lab scripts. The original media are retained so older links remain valid, but the electricity lesson players now reference the new media. No claims about old or new spoken-word accuracy are made without listening.

## Scope

14 bilingual thematic films plus 18 standalone experiment films, 86 slide pairs, 64 MP4s, 2,299 seconds of combined viewing time:

- First circuit lessons: charge, battery/load, wiring, conventional current.
- Schematics, voltage, resistance, Ohm's law, independent practice, power and energy.
- Components: resistors, potentiometers, conductors, batteries, fuses and meters (the existing 18 interactive experiments remain available).
- Heating in conductors, magnetic field and air-core turns, RL coil changeover.

The electrical foundation is the scope. Existing advanced optional AC/three-phase, RC, core/relay/transformer/motor stations are preserved; this revision does not introduce motor instruction or claim to cover every advanced station.

## Sources and review status

`decks.json` is the single source for localized slide titles, scripts, formulas, diagram types, captions and chapter lengths. Both languages use the same visual concepts and numbers. Numerical examples are checked in `check-examples.mjs` through the Electronics Engine; the existing physics and component test suites remain unchanged. Slides use an original square layout aligned with the previous VERAQIS palette; formulas are displayed separately from spoken-out numbers and units. The MP4s use separate language-specific speech recordings with no background music. Caption timings follow the slide boundaries.

`check.py` checks both language files, H.264/AAC tracks, exact slide durations, transcript/caption consistency, poster and audible-energy presence on each slide. All 64 passed. It does **not** demonstrate correct phonemes, word order, stress, or naturalness. The recordings were listened to and edited, including replacement takes for wiring, heating, Ohm’s law and other lessons. Synthesized voices can vary across edits and may still mispronounce words. The pending flag denotes outstanding independent fluent-speaker signoff. The player also offers device speech for supported local voices in the page language. This option reads the script while showing each paused slide, and never automatically selects a different language.

Each components route uses the corresponding part-<slug> MP4, two slide chapters and captions. The introductory overview is preserved in a disclosure. Starting another video, switching experiments, closing the overview or leaving the page stops the active reader. The lab remains usable without local speech.

## Localized chapter timing

The player, renderer and validation scripts use `timings[lang]` on a deck when present, falling back to `durations`. Do not use another language’s cue points. The pace edit removes long pauses while preserving the original speed of speech. Use the matching edited recordings, not the earlier longer audio, to render this revision. Run `node check-player.mjs` to verify all RU and EN seek positions.

## Reproduction and delivery

- `python render.py --slides ./frames --audio ./narration --out ./media` (Pillow, ffmpeg, DejaVu Sans fonts). Provide the recorded mono audio named `<lesson>-<lang>.m4a`; no silent substitute is produced.
- `python check.py` validates encoded media; `node check-examples.mjs` validates numerical examples.
- `film.js` mounts the same player on all relevant pages; it exposes chapter seeking and complete visible scripts. It does not change the laboratory equations or progress logic.
- `media.json` describes the currently packaged films. A missing track is reported explicitly instead of being silently presented as a finished narration.

Recorded speech source and continuation files are private production intermediates and not committed. The exported MP4, captions and posters are public project assets.
