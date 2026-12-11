# Rift Outpost (prototype)

An original retro first-person shooter for the browser, built around exploring rather than fighting: a long underground labyrinth dug into old catacombs, lit by torches, part of it under water, with a few places where you can see the night outside. Find your way from the first crypt to the rift at the far end and seal it.

- **The first crypt**: a short tutorial for moving, crouching, leaning, shooting and jumping.
- **The Drowned Vaults**: flooded corridors you wade through, a deep cistern you swim across, and a sunken tunnel you can only get through by diving.
- **The Ossuary**: dry corridors lined with bones, small crypts and the bone hall.
- **The Galleries**: near the surface, with sinkholes open to the sky and barred windows looking out over the valley.

Along the way there are eleven field notes to find, checkpoints that heal you, and a map that fills in as you explore.

## Play

Any static web server works, for example:

```
python -m http.server 8000
```

Then open http://localhost:8000 in Chrome, Edge or Firefox and click to start.

Computer: mouse to look and aim, left click to fire, WASD to move, Shift to sprint, Space to jump, C or Ctrl (hold) or X (toggle) to crouch, Q/E to lean, M or Tab for the map, Esc to pause (mouse sensitivity is in the pause menu).

Phone: play sideways. Left thumb is a joystick (push far forward to sprint), drag the right half of the screen to look, and use the on-screen FIRE (drag on it to aim), JUMP, CROUCH, lean ◀ ▶, MAP and pause buttons. Look sensitivity is in the pause menu.

In deep water you swim where you look: look down to dive, hold Space (JUMP) to rise, C (CROUCH) to sink. You have about fifteen seconds of air.

Ctrl and the browser: Ctrl+W closes a browser tab, and no web page can stop that on its own. So on a computer the game plays full screen, where Chrome and Edge hand those keys to the game instead (it can be switched off in the pause menu), and if the tab is about to close in the middle of a game the browser asks first. In Firefox, or outside full screen, use C to crouch.

## Files

- `js/map.js`: the first crypt as a character grid, what each map character means, light sources and tutorial hints
- `js/labyrinth.js`: builds the labyrinth around the first crypt from a fixed seed (mazes, hand-drawn rooms, water, windows, torches, field notes)
- `js/physics.js`: movement, collision, wading, swimming and breath, independent of rendering (shared with multiplayer later)
- `js/enemies.js`: the Husk creatures (behaviour and 3D model)
- `js/input.js`: keyboard/mouse and touch controls, combined into one input command
- `js/main.js`: level building, lighting, weapon, map screen, HUD and the game loop
- `js/textures.js`, `js/audio.js`: stone, bone, water and night-sky textures, and sound effects with a vault echo, wind and dripping water, all generated in code (no asset files)
- `tests/physics-test.js`: drives the real physics with scripted input, and checks that every part of the labyrinth can be reached and left again (`node tests/physics-test.js`)
- `vendor/three/`: bundled three.js (MIT licence)

## Planned

Co-op and versus over the local network and the internet: one player hosts, others join with a room code (WebRTC). Physics runs at a fixed 60 Hz and takes a plain input command, so the host can simulate everyone and clients can predict their own movement.
