# Sbitar36

**Drive to work. Save the hospital. Operate with your bare hands.**

Sbitar36 ("sbitar" is Darija for hospital) is a 3D open-city game in the browser. You play a new doctor at Sbitar 36, the oldest public hospital in Dar Lbida, a fictional Moroccan coastal city. The ministry wants to close the hospital and sell the land to a private clinic. You have five days before the inspector arrives.

Each day you:

1. **Wake up at home.** Walk out of your bedroom, down the corridor, and take the lift (call it, ride it down) or the stairs to the underground garage.
2. **Pick a car and drive across the city** through traffic and pedestrians, following the GPS to the hospital. Shift starts at 08:00, and arriving late costs reputation.
3. **Deal with roadside emergencies.** On day 3 an old fisherman collapses on the Corniche. Pull over, get out and do **CPR with your webcam**: move your hand up and down at 100–120 pushes a minute, ask a bystander to call 15, use the defibrillator, then the ambulance arrives and the paramedic takes over.
4. **Walk into the hospital** and talk to people: the nurse, the chief of surgery, worried families, the inspector. Your choices change the story.
5. **Operate in Theatre 1 with webcam hand tracking.** Pinch your thumb and index finger to grip, cut and stitch, while the patient's vitals fall in real time.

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

## Open-world HUD, phone, missions and progression

- **Missions.** Each day is a mission with a briefing screen, ordered objectives with GPS, and a *Mission complete* screen with rewards (`core/missions.js`).
  - **Mission 01, A Healthy Start:** pick up your stethoscope and badge from your desk, leave the flat, drive to Sbitar 36, walk in, meet the head doctor, then treat your first patient.
  - **Later days:** each is built from that day's story.
- **HUD** (`ui/gameHud.js`):
  - Top left: mission card with the mission, current objective and live distance.
  - Top right: clock, money, level with XP bar, reputation.
  - Bottom left: minimap. Bottom right: interaction prompts shown as `[E] Enter`.
- **Smartphone** (**P**, or **Esc** as the pause menu; the world pauses while it's open). Its apps:
  - **Missions:** today's missions, each with GPS buttons.
  - **Map:** set the GPS from anywhere.
  - **Inventory:** your medical kit, with usable items, plus everything you've bought.
  - **Profile:** level, XP, reputation, knowledge, fitness, savings and best operations.
  - **Contacts:** call Khadija, the chief, Reda and others.
  - **Settings:** graphics, webcam, save.
  - **Exit.**
- **Progression** (`core/progress.js`): XP and levels with career titles (Intern → Head of department), medical knowledge from operations, fitness, missions completed. XP comes from missions, operations (by stars) and errands.
- **Hospital exterior** (`world/hospital.js`):
  - A white Art Deco building with an arcaded ground floor and a zellige dado.
  - A Moorish entrance pavilion with a horseshoe arch and a wrought-iron door, under a green glazed-tile roof.
  - A bilingual *SBITAR 36* plaque, an *HÔPITAL PUBLIC* frieze and *URGENCES · المستعجلات*.
  - A waving Moroccan flag, and a cobbled forecourt with lanterns and benches.

## Live your day your way

The hospital shift is one of the things you can do each day, not the only one:

- **Plan with the map.** Press **M**, or click the minimap, for the full city map. **Click any place, or any street, to set the GPS.** The route shows on the map, minimap and compass. The side panel lists today's missions, each with its own *Set GPS* button.
- **Missions in any order.** The shift at Sbitar 36 starts at 08:00; arriving late costs reputation, and never showing up costs more. Errands change each day: a haircut before the inspection, a birthday gift for nurse Khadija, coffee with Reda, Hajj Abdellah's medicine, groceries (`data/errands.js`).
- **Places with 3D interiors you walk into** (`screens/placeScene.js`):
  - **Dar Lbida Mall:** five shops (clothes, gifts, supermarket, pharmacy, food court), a fountain, a mezzanine and shoppers.
  - **Salon Najat:** barber chairs and mirrors; sit down for a haircut.
  - **Café La Corniche:** sea view; order mint tea, and meet Reda if he's waiting.
  - **Marché Express:** a full supermarket (your Blender model) with five stocked aisles, back-wall shelving and checkouts. Shelves block you as you walk; you can buy from the aisles or at the checkout.
- **Money and time.** You earn money from operations and spend it in town. Things take game time, and buying the right item finishes the matching errand.
- **End the day when you choose** by going home to sleep. The summary lists patients, errands and purchases.

## Realistic characters with motion capture

The whole cast is realistic AI-generated 3D people: the **4 playable doctors**, **nurse Khadija**, the **chief of surgery**, **Youssef the paramedic**, and **6 city pedestrians** who also play Reda, Fatima, Hajj Abdellah and the inspector in the story (`src/models/<id>/model.glb`).

Out of the generator these are statues with no skeleton. A Blender script (`scripts/mocap_rig.py`, run with Blender 5.0's Python module) turns each one into an animated character:

1. It turns the model to face forward and scales it to the height of the reference skeleton (the Mixamo-standard *Xbot* from the three.js examples).
2. It finds the hands and poses the skeleton's arms to match the model's A-pose.
3. It welds the generator's split seams, then **skins every vertex** by its distance to each bone. Arms, legs and the head can only take vertices on their own side of the body, and the weights are smoothed across the mesh so clothes bend instead of tearing. (Blender's built-in heat solver gave broken weights on these meshes, so the weighting is our own.)
4. It retargets **motion-capture clips** (idle, walk, run, nod, head shake) from Xbot onto the new skeleton, bakes them, and exports a glTF.
5. glTF-Transform then cuts textures for the pedestrians to 1024 px.

In the game, walk and run speed follow the character's real speed. Crowds start their loops at random points, so people don't walk in step. Poses without a recorded clip (kneel, CPR, sit, drive, lying down) are made by tilting and lowering the whole body.

## Look

- **Photo textures from the city pack** on the generated city: real asphalt on every road (painted lane markings layered on top), concrete paving on the pavements, grass in the parks. High-rises (over 22 m) use the pack's photographed office facades with lit windows.
- **Procedural Casablanca facades** on every other building (`world/facades.js`). Each style is painted once in code as a colour map, a height map turned into a **normal map** (window recesses, frames and mouldings catch the sun), and a **roughness map** (glass is glossy, so windows reflect the sky). There are five styles:
  - **Art Deco:** wrought-iron balconies and pilasters.
  - **Residential, three versions:** teal, blue or brown shutters, some closed, some open, some half rolled down. They also have air conditioners, satellite dishes, laundry lines, curtains and rain stains under the sills.
  - **Modern:** ribbon windows.
- **Ground-floor shops:** every building has a 4.2 m shop floor with signboards in French and Arabic (pharmacie with the green cross, café, boulangerie, hanout, téléboutique…), lit shop windows, goods, doors, and closed roller shutters, some marked *à louer*. Storeys snap to real floor heights so windows never get cut off.
- **Roofs:** parapets, stair housings, water tanks, satellite dishes.
- **Street furniture:**
  - About 600 street trees in kerbside pits (you crash into them), benches facing the road, bins and stone kerbs, all GPU-instanced.
  - About 340 street lamps along every avenue.
  - Cars parked along the kerbs, which you collide with.
- **Post-processing:** soft bloom on lamps, signs, chrome and the sunset; SMAA anti-aliasing; ACES filmic tone mapping. Studio reflections on paint and glass.

## DIA Tower Bridge

Off the Corniche, two 140 m glass towers stand in the bay, joined by a 390 m bridge on concrete piers. It's visible from the whole seafront, and the towers' red aircraft-warning lights blink at the top (`world/landmark.js`).

How it got in:
1. **Source:** a 3ds Max architectural model, exported to OBJ. It is 636 × 763 m, about 480,000 faces, with about 300 filler buildings around it.
2. **Extract:** a Python pass kept only the towers and the bridge.
3. **Convert:** `scripts/obj2glb.mjs` turned the OBJ into glTF, one mesh per material.
4. **Simplify:** `scripts/simplify-landmark.mjs` (meshoptimizer) cut it from 694k to 233k triangles, 1.2 MB.
5. **Materials:** the model only carried random wireframe colours, so each part gets a real material in code: reflective curtain-wall glass, a dark stone podium, concrete piers, a steel deck and railings, and the warning lights.
6. **Fog:** the landmark and the sea use half-density fog, so they stay on the skyline instead of fading into the haze.

While doing this I also fixed an old bug: the city's ground plane ran 190 m past the beach and hid the sea. You can now see open water from the Corniche.

## Open-world systems (inspired by how GTA-style games work)

| System | How it works in Sbitar36 | Code |
|---|---|---|
| **World streaming** | The city is split into cells; only cells within ~430 m are drawn. The **Anfa Towers district**, a real 3D city model, is *downloaded and parsed when you drive near it* and *unloaded from memory* (geometry, textures, colliders) when you leave. Load and unload distances differ, so it doesn't flicker on and off at the edge. | `world/streaming.js`, `world/district.js` |
| **LOD (level of detail)** | Each city block is one LOD object: all its detailed buildings (textured facades, parapets, water tanks, awnings, shadows) merged into a few meshes, and a cheap plain version for distances over 170 m. | `world/cityBuild.js`, `world/merge.js` |
| **Draw-call budget** | Hundreds of small meshes are merged into one mesh per material: the blocks, roads and crossings, the garage, every car model (wheels kept separate so they spin). All traffic and parked cars are **GPU instanced**, 5 draw calls for every car in the city. A street scene went from about 3,200 draw calls to 280–520. | `world/merge.js`, `world/vehicles.js` (CarFleet) |
| **Adaptive graphics** | The game measures its real frame rate. If it stays under ~38 fps it drops a level: High (bloom + SMAA) → Medium (no post-processing, 1× pixels) → Low (no shadows, 0.75× pixels). Press **G** to choose yourself. | `game.js` (governor) |
| **Culling** | Off-screen objects are skipped (frustum culling); distant cells and far pedestrians are hidden and not animated. | three.js + `streaming.js`, `npcs.js` |
| **Traffic AI** | Cars follow lanes (driving on the right), choose straight, left or right at each junction on smooth curves, keep a following distance, stop at red lights and for pedestrians on zebra crossings, and never deadlock. | `world/npcs.js` (Traffic) |
| **Traffic lights** | Every intersection cycles green, amber, red per axis, offset so the city doesn't switch all at once. Pedestrian crossings follow the same phases. | `world/trafficLights.js` |
| **Pedestrian AI (behaviour tree)** | Pedestrians walk around their block, choose to cross, wait at the kerb for the green man, hurry if the light turns amber mid-crossing, jump out of the way of fast cars, and scatter when you honk (**H**). | `ai/bt.js`, `world/npcs.js` (Pedestrians) |
| **Vehicle physics** | Real momentum: the body can point one way while the car slides another, tyre grip pulls the sideways velocity back, and the handbrake removes rear grip so you drift. Steering is reduced at speed. The car bounces off walls instead of stopping dead, and the body rolls in corners and pitches under braking. Tyres squeal when sliding. | `world/physics.js` |
| **Realistic characters and cars** | AI-generated 3D doctors rigged automatically; real car models with spinning, steering wheels. | `world/models.js`, `world/carModels.js` |

## Home, lift and garage

Every day starts in **your flat on the 4th floor**: a bedroom with a window over the city, a corridor with the neighbours' doors, a **lift** with sliding doors and a floor display that counts down, and a **stairwell**. Doors open by themselves as you walk up to them, and the camera pulls in so it never goes through a wall (`screens/homeScene.js`, `world/props.js`).

You arrive in the **underground garage**, a real 3D scene (Blender → glTF), from the lift or the stairs. Your four cars are parked in it: the **Mercedes-Benz 560 SEL**, **Bugatti Chiron**, **Nissan GT-R** and **McLaren P1 GTR**. Walk to one, press **E** and drive to the exit. **The roller door rolls up by itself as your car approaches**, with a flashing amber light, and you come out in the city in that car.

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
| **Nano Banana 2** (Google), through Artlist | Title key art, the character-select and operating-theatre backdrops, character portraits for dialogue, the roadside scene, full-body A-pose references of the doctors, **photoreal surgical fields** for all three operations (image-to-image edits keep the same patient through each stage: shard removed, appendix exposed, appendix removed), and lift textures. |
| **Nano Banana 2**, inventory sheet and phone wallpaper | The 9 medical items in the phone's inventory, from one consistent product-shot sheet, and the Casablanca night wallpaper. |
| **Tripo H3.1** image-to-3D, through Artlist | Turned the full-body references into realistic, textured 3D models of the four doctors and nine NPCs (GLB). |
| **Claude-written rigging pipeline** | `scripts/mocap_rig.py` (Blender): orientation, skeleton fitting, our own skin weights, and motion-capture retargeting for all 13 characters. A code auto-rigger in `world/models.js` is the fallback for any new static model. |
| **Xbot motion capture** (three.js examples, Mixamo-standard skeleton) | Source of the idle, walk, run, nod and head-shake clips retargeted onto every character. |
| **Mixamo** (Adobe, optional) | Extra clips: an FBX named after its action (`kneel.fbx`, `cpr.fbx`, `sit.fbx`…) placed next to a model is picked up automatically. |
| **Browser speech synthesis** | Voices the dialogue lines. |
| **Web Audio API** | All sound is synthesised in code: engine, siren, heart monitor (its pitch drops with oxygen), CPR metronome. |
| **Blender 5.0 (`bpy`, scripted)** | Opened the garage `.blend`, split out the Bugatti, simplified meshes, exported both to glTF. |
| **glTF-Transform + meshoptimizer** | Compressed the GT-R model; converted the city district OBJ to an optimised glTF and computed its colliders. |
| **Playwright** | Automated runs in a headless browser: character select, driving, the hospital, dialogue, surgery and CPR with the ambulance arrival. |

No paid per-call AI runs while the game is played, so it's free for judges. Generated art was downloaded and is shipped with the game.

## Supermarket model

`src/places/market.glb` comes from a user-supplied Blender scene, `convience_store.blend`:
1. Blender's Python module opened the scene, removed the lights and camera, and turned text into meshes.
2. It simplified the tin-can arrays, which went from 1.27M to 358k triangles in total.
3. It cut the packed textures down to 1024 px and exported glTF.
4. glTF-Transform then merged everything into 31 draw calls (6.2 MB, compressed with meshopt).

A 0.5 m occupancy grid, worked out from the geometry with trimesh (`market-grid.json`), stops you walking through shelves. The shelf textures are product photos from Unsplash that show real brands. Replace them with unbranded textures before any commercial release.

## Architecture

```
src/
  game.js              state machine: title → select → home → garage → city ⇄ hospital ⇄ surgery → summary; quality governor
  core/                input (keys, mouse, webcam hand), hand tracker, audio, career rules, save, RNG, art loader
  world/               city generator, three.js city build, physics (car, walker, collisions),
                       traffic and pedestrians, procedural animated characters, realistic model loader
  screens/             one file per scene: title, select, home, garage, city, hospital, surgery, summary
  surgery/             cases (data), SurgerySim (rules, pure), SurgeryRenderer (canvas)
  cpr/                 CprSim + PushDetector (pure), CprUI (overlay)
  data/                avatars, story (5 days, people, roadside scripts)
  ui/dialogue.js       typewriter dialogue with choices and effects
tests/logic.test.js    rules for surgery, CPR, physics, the city, career and story
```

Game rules (surgery, CPR, physics, city layout, career) are pure modules with no DOM, so they're unit-tested. Scenes only wire those rules to rendering and input.

## Medical content

Sbitar36 is a simplified game, not medical training. Each step explains the real reason behind it: direct pressure on bleeding, cleaning from the wound outward, McBurney's point, the CPR rate and sequence, defibrillator pad placement. In a real emergency in Morocco, call **15** (or **112** from a mobile).

## Intro film and luxury apartment
- **Intro film**: every launch opens on a ~50-second action short made in the game engine itself, so the city, cars and the four doctors look exactly as they do in play: a drone flight in over the bay, an ambulance run, Hamza's car flat out, Nora doing CPR in the park, Imane and Mehdi in theatre, then a hero walk out of Sbitar 36 and the logo. Music: an Artlist (Lyria 3 Pro) Moroccan-flavoured trailer theme, `src/intro/theme.mp3`, fetched by `npm run art`; it continues under the title and select screens. Skip with Enter, Space or Esc.
- **Sound**: everything else is synthesised in `src/core/audio.js` (no files): footsteps that follow your pace and the floor (marble, carpet, asphalt), doors, car doors, the lift bell and cabin hum, the garage shutter, engine, siren, tyre squeal, heart monitor, heartbeat, UI clicks, phone notifications, the mission-complete fanfare, and an ambience bed for each place (city traffic and birds, hospital PA chimes and voices, garage drips, mall chatter, room tone).
- **Bedroom**: marble floor, walnut wainscot with gold trim, silk walls, coffered ceiling with cove light, floor-to-ceiling window over the city, velvet curtains, Persian rug. Bed, sofa, dresser, crystal chandelier and two olive trees are Artlist text-to-3D models, cut from ~1.4M to 25–40k triangles each by `scripts/slim-furniture.mjs` (3.3 MB for all five).
