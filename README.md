# Rift Outpost (prototype)

An original retro sci-fi shooter for the browser. This first prototype is a short intro map for testing movement and atmosphere: full mouse look, sprint, jump, crouch, and leaning around cover.

## Play

Any static web server works, for example:

```
python3 -m http.server 8000
```

Then open http://localhost:8000 in Chrome, Edge or Firefox and click to start.

Computer: mouse to look and aim, left click to fire, WASD to move, Shift to sprint, Space to jump, Ctrl (hold) or C (toggle) to crouch, Q/E to lean, Esc to pause (mouse sensitivity is in the pause menu).

Phone: play sideways. Left thumb is a joystick (push far forward to sprint), drag the right half of the screen to look, and use the on-screen FIRE (drag on it to aim), JUMP, CROUCH, lean ◀ ▶ and pause buttons. Look sensitivity is in the pause menu.

## Files

- `js/map.js`: the intro map as a character grid, plus lights and tutorial hints
- `js/physics.js`: movement and collision, independent of rendering (shared with multiplayer later)
- `js/enemies.js`: the Husk creatures (behaviour and 3D model)
- `js/input.js`: keyboard/mouse and touch controls, combined into one input command
- `js/main.js`: level building, weapon, HUD and the game loop
- `js/textures.js`, `js/audio.js`: textures and sound effects generated in code (no asset files)
- `tests/physics-test.js`: drives the real physics through the map (`node tests/physics-test.js`)
- `vendor/three/`: bundled three.js (MIT licence)

## Planned

Co-op and versus over the local network and the internet: one player hosts, others join with a room code (WebRTC). Physics runs at a fixed 60 Hz and takes a plain input command, so the host can simulate everyone and clients can predict their own movement.
