# REDLINE — Sunset Cape

**[Play in your browser](https://vorojar.github.io/redline-road-rash/)**

Race seven other riders along 3.6 km of coastal road. Hold W or ↑ to accelerate. Release to coast. The race clock and rivals wait for your first throttle input after the countdown. Assisted mode still follows bends and limits corner speed. Change lanes to pull alongside a rival, then tap Attack. Release the steering controls to let the bike dodge traffic. If you steer into an oncoming car or react too late, you can still crash.

Finish first for the gold cup or second for the silver cup. Each cup has its own confetti and music. Mute sound from the menu or results screen. With reduced motion enabled on your device, trophies stay still and confetti is off.

## Garage and replay

Choose Rook, Apex, Bruno or Vega and drag the scene to orbit the bike. Viper balances handling and acceleration, Phantom turns faster and Revenant accelerates harder. Select one of five fixed conditions or Dynamic to change the light and weather along the route.

Choose **Replay & Photo** from Pause or Results. Drag the timeline, jump to the latest clash at quarter speed, orbit the rider and adjust the camera. **Save PNG** captures the frame without the controls. The replay stays in memory for this race only. It retains up to 5,400 samples and drops the oldest ones on long rides.

## Gear

Ride through a colored ring to equip a handheld bonus. Orange (Wooden Club) refills boost on contact, blue (Iron Bar) reduces balance loss, and purple (Iron Chain) speeds recovery and extends combos. Each bonus has three charges. Attack automatically selects Sweep, Drive or Whirl for the equipped gear. Each move has its own animation and audio for movement and contact. Without gear, the same button punches or kicks.

Rivals can collect gear too. A perfect block swaps gear. A knockout can transfer gear to an empty slot. Dropped gear keeps its remaining charges and can be recovered. The chain follows the glove with a fixed-step simulation. Road rings and pickups are arcade effects.

## Controls

| Action | Keyboard | Gamepad | Phone or tablet in landscape |
| --- | --- | --- | --- |
| Start or race again | Enter | Start | Start Race or Race Again |
| Throttle | Hold W or ↑ | Hold RT | Hold Gas |
| Attack | Space or J | A | Fist |
| Block | K or E | LB | Shield |
| Change lanes | A / D or ← / → | Left stick or D-pad | Left and right arrows |
| Boost while accelerating | Shift | RB | Lightning bolt |
| Brake | S or ↓ | LT | Brake |
| Pause or resume | Esc | Start or B | Pause or Resume |

## Racing tips

- After the harbor turns, sixth gear takes you past 200 km/h. Look for the marina, cliff road, mountain tunnel, sea bridge, elevated city roads and hillside villas. Engine sounds change with gear, throttle and the distance to other riders.
- Your rider targets either side automatically. Release and press Attack again after a hit to follow up with a kick. Block during the last 0.24 seconds before a hit to counter. The cyan bar shows your guard stamina. The white bar shows your balance.
- A glancing hit slows you down. A hard collision or loss of balance can knock you off the bike. You remount after 2.6 seconds.
- [Manual mode](https://vorojar.github.io/redline-road-rash/?manual) lets you steer freely, reverse, drift and explore the marina. Assisted and Manual modes keep separate personal bests.

Switching away from the game or rotating to portrait pauses the race. Press F to check the renderer, frame rate and resolution.

## Local development

The game lives in `coast/` and uses TypeScript, Three.js, Rapier 3D and Vite. Desktop prefers WebGPU. Touch devices and Android use WebGL 2 with smaller models, textures and 200 m road sections. The garage opens while the other bikes and physics load. A single tap on Start Race queues the start. Use Node.js 22.13 or later. On macOS, double-click the `.command` launcher at the repository root, or run the following commands.

```bash
cd coast
npm ci
npm run dev
```

Run `./scripts/verify.sh` from the repository root to test the game, check types and build for production. Run `npm exec vite preview` from `coast/` to preview the build. Deploy the contents of `coast/dist/` to the root of the GitHub Pages branch `gh-pages` using relative paths.

- Use `?test` to avoid reading or writing personal bests. Add `&touch` to check the touch layout or `&gl` to force WebGL 2.
- The simulation runs at 120 Hz and interpolates finish times at the line. This version keeps earlier records intact and uses `redline.coast3600.auto.v2` and `redline.coast3600.manual.v2` for the current course.
- See [credits and licenses](coast/public/coast-credits.html) for assets, sound, fonts and software.

## Simulation and models

- The single-track model shares tire grip between steering and braking. The game computes lean and suspension, while Rapier handles collisions. Cars move back to their lanes after impacts. Rivals respond to curves and traffic.
- A crash separates the bike from the rider's 15-joint rig. Both move in 3D. Restarting releases the previous physics world.
- Rider animation combines keyframes, pose blending and inverse kinematics for hands and feet. The game builds additional parts such as the tail, exhaust, bars and armor in `coast/src/coachwork.ts`.

The exported GLB files are ready for development and release. Only run the following commands from the repository root to rebuild the base model. The export tools install in a temporary directory.

```bash
mkdir -p work/coast/models
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python scripts/build_rider.py -- --coast
cp scripts/pack-coast.mjs work/coast/models/
npm install --prefix work/coast/models @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@1.3.0 sharp@0.35.6
node work/coast/models/pack-coast.mjs
node work/coast/models/pack-coast.mjs --mobile
```
