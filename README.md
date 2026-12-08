# MiniVillage Simulation — 3D Open-World Browser Game

A stylized miniature 3D Kerala village open-world sandbox with morning, golden-evening, and night lighting. Built with **Vite** and **Three.js**, it uses modular ES6 files, procedural PBR canvas textures, custom GLSL shaders, `THREE.InstancedMesh` batching, and Web Audio API sound synthesis.

Walk around the village as a Kerala man in a traditional *mundu* and shirt, discover **5 iconic parked Kerala vehicles** across the village, and hop in to ride or drive any of them!

## Folder Structure

```text
minivillage-simulation/
├── index.html
├── package.json
├── README.md
└── src/
    ├── style.css
    ├── main.js       # Renderer, golden-hour/night lighting, character/vehicle switching, camera rig
    ├── character.js  # Playable Kerala man in white mundu & shirt with procedural walk/run animation
    ├── vehicle.js    # 5 parked rideable vehicles: Auto-Rickshaw, Royal Bullet, Scooter, Classic Sedan, KSRTC Bus
    ├── world.js      # Procedural PBR textures, terrain, canal shader, bridges, Kerala houses, chayakada, vallam, power lines
    ├── foliage.js    # InstancedMesh coconut palms (wind-sway vertex shader), banana plants, grass tufts
    ├── audio.js      # Web Audio API per-vehicle engine hum, horns & footsteps
    └── ui.js         # Minimal HUD, live 2D minimap with vehicle markers, contextual Ride/Exit prompt, toggles
```

## Setup & Run

```bash
npm install
npm run dev
```

## Controls

- **Walk / Drive**: `W A S D` or `Arrow Keys` (or on-screen pad)
- **Ride / Exit Vehicle**: `E` or `F` (or click the floating **Ride / Exit** button when near any vehicle)
- **Run (On Foot) / Handbrake Drift (Driving)**: `Spacebar` or `Shift`
- **Vehicle Horn**: `H` (or 📯 button)
- **Camera Mode**: `C` (Follow Cam / Bird's-Eye Diorama View) + **Mouse Drag** to orbit, **Scroll** to zoom
- **Time of Day**: `T` (Golden Evening → Starry Night → Morning)
- **Mute Audio**: `M`
