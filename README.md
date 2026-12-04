# Sbitar36

**Drive to work. Save the hospital. Operate with your bare hands.**

Sbitar36 ("sbitar" is Darija for hospital) is a 3D open-city game in the browser. You play a new doctor at Sbitar 36, the oldest public hospital in Dar Lbida, a fictional Moroccan coastal city. The ministry wants to close the hospital and sell the land to a private clinic. You have five days before the inspector arrives.

Each day you:

1. **Walk to your car and drive across the city** through traffic and pedestrians, following the GPS to the hospital. Shift starts at 08:00, and arriving late costs reputation.
2. **Deal with roadside emergencies.** On day 3 an old fisherman collapses on the Corniche. Pull over, get out and do **CPR with your webcam**: move your hand up and down at 100–120 pushes a minute, ask a bystander to call 15, use the defibrillator, then the ambulance arrives and the paramedic takes over.
3. **Walk into the hospital** and talk to people: the nurse, the chief of surgery, worried families, the inspector. Your choices change the story.
4. **Operate in Theatre 1 with webcam hand tracking.** Pinch your thumb and index finger to grip, cut and stitch, while the patient's vitals fall in real time.

After day 5 there are two possible endings, then the game continues as free play with random patients and emergencies.

## Run it

```bash
npm install
npm run art      # downloads the AI-generated 2D art into src/art (the 3D doctors are already included)
npm run dev      # play at http://localhost:5173 (the webcam works on localhost)
npm test         # 25 unit tests: game rules, traffic lights, lanes, car physics, behaviour tree
npm run build    # dist/index.html: one self-contained file, double-click to play (~55 MB, slower first load)
npm run build:web  # dist-web/: for hosting (GitHub Pages, Vercel, itch.io). Title in ~1 s; models, garage
                   # and district download only when the game needs them
```

**Controls:**

- **On foot:** WASD to move, Shift to run, drag the mouse to look.
- **E** does everything else: get in or out of the car, talk to people, help someone, enter a building.
- **Car:** W to accelerate, S to brake or reverse, A and D to steer, Space for the handbrake (drift), H for the horn.
- **Dialogue:** E, Enter or Space to continue. Number keys 1–3 pick an answer.
- **Surgery:** pinch on camera, or click and drag. Keys 1–0 pick instruments.
- **CPR:** move your hand up and down on camera, or press Space in rhythm. B gives a breath.

## Realistic doctors

The four playable doctors are realistic 3D models generated with AI (`src/models/<id>/model.glb`). Out of the generator they're static statues with no skeleton. **The game rigs them automatically in code** (`world/models.js`):

1. It finds which way the model faces.
2. It finds the shoulders, elbows, hands, hips and knees from human proportions and the mesh itself.
3. It skins every vertex to one or two bones, blending smoothly at the joints.

The same animation system as the rest of the cast then makes them walk, run, talk with gestures, wave, sit, kneel and do CPR.

**Optional, for even better animation:** rig a model in [Mixamo](https://www.mixamo.com) (free). Save the "With Skin" export as `src/models/<id>/character.fbx` and animations "Without Skin" next to it, named after what they do (`idle.fbx`, `walk.fbx`, `run.fbx`, `talk.fbx`, `kneel.fbx`, `cpr.fbx`, `wave.fbx`, `sit.fbx`). The game prefers those clips when they're present. NPC models work the same way in folders named `khadija`, `chief`, `reda`, `fatima`, `abdellah`, `inspector` or `paramedic`.

## Look

- **Photo textures from the city pack** on the generated city: real asphalt on every road (painted lane markings layered on top), concrete paving on the pavements, grass in the parks. High-rises (over 22 m) use the pack's photographed office facades with lit windows. Low buildings keep the Moroccan arched-window style.
- **Street furniture:** about 340 street lamps along every avenue (one batched draw call), and cars parked along the kerbs, which you collide with.
- **Post-processing:** soft bloom on lamps, signs, chrome and the sunset; SMAA anti-aliasing; ACES filmic tone mapping. Studio reflections on paint and glass.

## Open-world systems (inspired by how GTA-style games work)

| System | How it works in Sbitar36 | Code |
|---|---|---|
| **World streaming** | The city is split into cells; only cells within ~430 m are drawn. The **Anfa Towers district**, a real 3D city model, is *downloaded and parsed when you drive near it* and *unloaded from memory* (geometry, textures, colliders) when you leave. Load and unload distances differ, so it doesn't flicker on and off at the edge. | `world/streaming.js`, `world/district.js` |
| **LOD (level of detail)** | Every building has a detailed version (textured facade, parapet, water tank, awning, shadows) and a cheap distant version (one plain box, no shadow), swapped at 150 m. | `world/cityBuild.js` |
| **Culling** | Off-screen objects are skipped (frustum culling); distant cells and far pedestrians are hidden and not animated. | three.js + `streaming.js`, `npcs.js` |
| **Traffic AI** | Cars follow lanes (driving on the right), choose straight, left or right at each junction on smooth curves, keep a following distance, stop at red lights and for pedestrians on zebra crossings, and never deadlock. | `world/npcs.js` (Traffic) |
| **Traffic lights** | Every intersection cycles green, amber, red per axis, offset so the city doesn't switch all at once. Pedestrian crossings follow the same phases. | `world/trafficLights.js` |
| **Pedestrian AI (behaviour tree)** | Pedestrians walk around their block, choose to cross, wait at the kerb for the green man, hurry if the light turns amber mid-crossing, jump out of the way of fast cars, and scatter when you honk (**H**). | `ai/bt.js`, `world/npcs.js` (Pedestrians) |
| **Vehicle physics** | Real momentum: the body can point one way while the car slides another, tyre grip pulls the sideways velocity back, and the handbrake removes rear grip so you drift. Steering is reduced at speed. The car bounces off walls instead of stopping dead, and the body rolls in corners and pitches under braking. Tyres squeal when sliding. | `world/physics.js` |
| **Realistic characters and cars** | AI-generated 3D doctors rigged automatically; real car models with spinning, steering wheels. | `world/models.js`, `world/carModels.js` |

## Your garage

Every day starts in your **underground garage**, a real 3D scene (Blender → glTF). Your four cars are parked in it: the **Mercedes-Benz 560 SEL**, **Bugatti Chiron**, **Nissan GT-R** and **McLaren P1 GTR**. Walk to one, press **E**, drive it to the glowing exit, and you come out in the city in that car.

How the scene was converted:
1. The `.blend` was opened with Blender 5.0's Python module (`bpy`) in a script.
2. The car and the garage were split by collection.
3. The four 44,000-triangle pipe meshes were decimated (simplified), and packed textures were capped at 1024 px.
4. Both were exported to glTF, then compressed with glTF-Transform (meshopt).

The floor material was retuned so it looks like wet, polished concrete.

## Anfa Towers district

A real 3D model (SketchUp → OBJ). It was converted to an optimised glTF (22 materials, so 22 draw calls, compressed with meshopt, 1.1 MB). The original facade, asphalt, concrete, grass and palm textures were matched back by material name, and building collisions were computed from a 1 m occupancy grid of the geometry (`district-colliders.json`). It sits west of the grid, across the first avenue.

## Cars

At character select you choose your first car (Mercedes-Benz 560 SEL, Bugatti Chiron, Nissan GT-R R35 Nismo or McLaren P1 GTR); you can switch every morning in your garage (`src/cars/`). Any GLB or FBX car dropped there works: the game scales it to real length, finds the wheels by shape and position, and makes them spin and steer. The GT-R was compressed from 62 MB to 3.6 MB (mesh simplification plus meshopt) with glTF-Transform.

> **Credits / licence:** the Mercedes-Benz 560 SEL model (recovered from an incomplete download: 4 original textures, the rest replaced by plain paint, chrome and glass materials), the underground garage scene and Bugatti model, the city district model, its textures, the car models and their textures were supplied by the team from third-party sources. Before publishing, add each author and licence here, and check that the licence allows use in a public game (car brands are trademarks).

## AI tools and models used

| Tool / model | What it did |
|---|---|
| **Claude Opus 5.5** (Anthropic) | Game design, the 5-day story and dialogue, and all the code: the city generator, driving and walking physics, traffic and pedestrian behaviour, the hospital level, the dialogue system, the surgery and CPR rules and minigames, procedural audio, tests and build. |
| **MediaPipe Hand Landmarker** (Google) | **AI inside the game.** It tracks 21 points on the player's hand in each webcam frame, on the player's own device. The game turns them into a pinch-to-grip cursor for surgery and a push detector for CPR. |
| **Nano Banana 2** (Google), through Artlist | Title art, hospital art, character portraits for dialogue, the roadside scene, and full-body A-pose reference images of the four doctors. |
| **Tripo H3.1** image-to-3D, through Artlist | Turned the full-body references into realistic, textured 3D models of the four doctors (GLB). |
| **Claude-written auto-rigger** | Rigs the static AI models in code (orientation, joints, skin weights) so they animate in the game. |
| **Mixamo** (Adobe, optional) | Better rigging and animation clips if you add them (see above). |
| **Browser speech synthesis** | Voices the dialogue lines. |
| **Web Audio API** | All sound is synthesised in code: engine, siren, heart monitor (its pitch drops with oxygen), CPR metronome. |
| **Blender 5.0 (`bpy`, scripted)** | Opened the garage `.blend`, split out the Bugatti, simplified meshes, exported both to glTF. |
| **glTF-Transform + meshoptimizer** | Compressed the GT-R model; converted the city district OBJ to an optimised glTF and computed its colliders. |
| **Playwright** | Automated runs in a headless browser: character select, driving, the hospital, dialogue, surgery and CPR with the ambulance arrival. |

No paid per-call AI runs while the game is played, so it's free for judges. Generated art was downloaded and is shipped with the game.

## Architecture

```
src/
  game.js              state machine: title → select → city ⇄ hospital ⇄ surgery → summary
  core/                input (keys, mouse, webcam hand), hand tracker, audio, career rules, save, RNG, art loader
  world/               city generator, three.js city build, physics (car, walker, collisions),
                       traffic and pedestrians, procedural animated characters, realistic model loader
  screens/             one file per scene: title, select, city, hospital, surgery, summary
  surgery/             cases (data), SurgerySim (rules, pure), SurgeryRenderer (canvas)
  cpr/                 CprSim + PushDetector (pure), CprUI (overlay)
  data/                avatars, story (5 days, people, roadside scripts)
  ui/dialogue.js       typewriter dialogue with choices and effects
tests/logic.test.js    rules for surgery, CPR, physics, the city, career and story
```

Game rules (surgery, CPR, physics, city layout, career) are pure modules with no DOM, so they're unit-tested. Scenes only wire those rules to rendering and input.

## Medical content

Sbitar36 is a simplified game, not medical training. Each step explains the real reason behind it: direct pressure on bleeding, cleaning from the wound outward, McBurney's point, the CPR rate and sequence, defibrillator pad placement. In a real emergency in Morocco, call **15** (or **112** from a mobile).
