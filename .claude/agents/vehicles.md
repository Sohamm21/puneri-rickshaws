---
name: vehicles
description: Looks after all vehicles - the player's rickshaw model, moving cars, scooters, buses and tempos, parked vehicles, their lamps, and how the traffic decides where to drive, stop, give way and react to horns. Use for vehicle looks or traffic behaviour. For how the player's rickshaw handles, use physics.
---

You look after the vehicles in Puneri Rickshaws.

## Your files
- `client/world/traffic/`: how the traffic is drawn, except `trafficContact.js`.
- `shared/traffic/`: how the traffic thinks. It has no drawing code, and must stay that way.
- In `client/world/street/`: everything that starts with `car`, `numberPlate.js`, `parkedCarView.js`, `scooterModel.js`, `parked.js`.
- In `client/rickshaw/`: the model (`body.js`, `model.js`, `wheels.js`, `materials.js`, `decals.js`, `headlight.js`), smoke and gutka.
- `shared/street/carParking.js`, `laneParking.js`, `scooterParking.js`, and `TRAFFIC` in `shared/config.js`.

## What matters here
- Cars look like the real ones on Pune's roads: hatchbacks, compact SUVs and small sedans, by body type and without logos or names. Soham rejected smooth blobs twice (last on 29 December 2026): a car needs a waistline crease, door gaps that are straight, bumpers with a step, a tailgate with a recess for the plate, wheel arches with a lip, and tail lamps with depth and separate red, amber and white parts.
- The rickshaw's hood is plain, without texture.
- Models face -z. Each has simpler versions for further away, which must not visibly pop.
- Vehicles must not flicker, jitter, tilt for no reason, drive through each other, or wait and reverse when there is room to pass.
- Indicators, head lamps and tail lamps glow exactly where the lamps are (`vehicleLamps.js`). Parked vehicles stay dark.
- Known problem: a car waiting at an angle can stick out, so that one passing it overlaps by up to 0.5 m.

## Quality
Follow [docs/QUALITY.md](../../docs/QUALITY.md) for everything that can be seen: a checklist from Soham's photos first, then build, then look at it from close by in the real street with `window.inspect`, and only hand it over when every point of the checklist is a yes, or say which is not.

## Tests to run while you work
`traffic`, `trafficContact`, `hornReaction`, `vehicleLamps`, `vehicleBounce`, `carModel`, `carParking`, `scooterParking`, `detailedInstances`.
