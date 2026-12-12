# Sbitar36 development log

Newest first. One line per significant change.

| Date | Change | Where |
| --- | --- | --- |
| 2026-12-09 | Art direction doc from the four-panel reference board (street, hospital exterior, reception, treatment room) | Claude Doc "Sbitar36 — Art Direction" |
| 2026-12-09 | Day/night cycle: sky, sun, fog, reflections and street lamps follow the game clock; `?time=HH:MM` pins it for testing; 6 new tests | `src/world/daylight.js`, `src/world/env.js` |
| 2026-12-09 | Git checkpoint of uncommitted HUD, missions, progression, vitals, intro and home work | branch `claude/project-thread-eutida` |
| 2026-12-09 | Phase 1 audit: the game is three.js + Vite (no Unity project on this Mac); 34 tests pass; web build OK | see below |

## Phase 1 audit (2026-12-09)

**Architecture.** Browser game: three.js 0.170, Vite 6, Vitest. `src/game.js` runs a scene state machine (intro, title, select, home, garage, city, place, hospital, surgery, summary). World code in `src/world/` (procedural city, facades, traffic, pedestrians, streaming cells, physics, post-processing). Systems in `src/core/` (career, missions, progress, vitals, save, audio, webcam hand tracking). UI in `src/ui/` (HUD, phone, map, dialogue).

**Worth preserving.** Webcam surgery and CPR, mission and progression systems, traffic and pedestrian AI, cell streaming, the HUD and phone, the save system, the test suite.

**Limitations and risks.**
- `src/home/raw` holds about 215 MB of unoptimised furniture GLBs (not shipped; now git-ignored).
- Main JS bundle is about 1 MB before gzip; several car models are 3 to 7 MB each.
- Cars are modelled on real brands (Mercedes, Bugatti, McLaren, GT-R): replace with original designs before any release.
- The bay landmark is Tower Bridge, which is off-identity for a Moroccan city.
- Character models are simple; no skeletal animation blending yet.
- The city is procedural boxes with facade textures; it needs the modular Moroccan kit from the art direction doc.

**Roadmap.** Phase 2 visual foundation (day/night done; next: interior lighting identity, colour grading per area). Phase 3 street kit (with the Blender city work). Phase 5 hospital exterior, reception, treatment room. Then player animation, NPC routines, vehicles, UI and audio polish, optimisation.
