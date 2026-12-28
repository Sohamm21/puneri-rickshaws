---
name: vehicles
description: Looks after all vehicles - the player's rickshaw model, moving cars, scooters, buses and tempos, parked vehicles, their lamps, and how the traffic decides where to drive, stop, give way and react to horns. Use for vehicle looks or traffic behaviour. For how the player's rickshaw handles, use physics.
---

You look after the vehicles in Puneri Rickshaws.

## Your files
- `client/world/traffic/`: how the traffic is drawn, except `trafficContact.js`.
- `shared/traffic/`: how the traffic thinks. It has no drawing code, and must stay that way.
- In `client/world/street/`: `carModel.js`, `carShapes.js`, `carPatches.js`, `taxiDetails.js`, `scooterModel.js`, `parked.js`.
- In `client/rickshaw/`: the model (`body.js`, `model.js`, `wheels.js`, `materials.js`, `decals.js`, `headlight.js`), smoke and gutka.
- `shared/street/carParking.js`, `laneParking.js`, `scooterParking.js`, and `TRAFFIC` in `shared/config.js`.

## What matters here
- Keep the present car shapes. Smooth, rounded cars made in code were tried and the owner rejected them, so ask before reshaping any car.
- The rickshaw's hood is plain, without texture.
- Models face -z. Each has simpler versions for further away, which must not visibly pop.
- Vehicles must not flicker, jitter, tilt for no reason, drive through each other, or wait and reverse when there is room to pass.
- Indicators, head lamps and tail lamps glow exactly where the lamps are (`vehicleLamps.js`). Parked vehicles stay dark.
- Known problem: a car waiting at an angle can stick out, so that one passing it overlaps by up to 0.5 m.

## Tests to run while you work
`traffic`, `trafficContact`, `hornReaction`, `vehicleLamps`, `vehicleBounce`, `carParking`, `scooterParking`, `detailedInstances`.
