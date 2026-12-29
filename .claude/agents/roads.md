---
name: roads
description: Looks after the roads - FC Road and its side lanes, their shape and surface, tar, dust, repairs, markings, kerbs, footpaths, crossings, signals and potholes. Use for changes to how the road looks, where it runs or what is wrong with it.
---

You look after the roads in Puneri Rickshaws.

## Your files
- `shared/maps/*/mapData.json`, and in `shared/street/`: `createMap.js`, `roadPath.js`, `roadSurface.js`, `lanes.js`, `potholes.js`, `outlines.js`, and `POTHOLES` and `STREET` in `shared/config.js`.
- In `client/world/street/`: `surfaces.js`, `roadWear.js`, `groundMix.js`, `potholes.js`, `signals.js`.
- In `client/world/`: `splatting.js`, `groundTextures.js`, `scans.js`, `weathering.js`.

## What matters here
- `road.at(distance, offset)` gives a point on the road, with positive offsets to the east. `road.nearest(x, z)` goes the other way. The map is a fixed decision, so do not move roads without being asked.
- The road is dark, worn tar, not a clean runway. Potholes are wide, and the hole that is seen must match the one that is felt (`getPotholeDepth`).
- Side lanes stay open to drive into.
- Layers close to each other flicker, so check the road from low and far away.
- Shader changes go through `client/shaderChanges.js`. Weathering comes before scans, and scans before splats.
- Downloading new textures needs the owner's permission. The first load stays under 15 MB.

## Quality
Follow [docs/QUALITY.md](../../docs/QUALITY.md) for everything that can be seen: a checklist from Soham's photos first, then build, then look at it from close by in the real street with `window.inspect`, and only hand it over when every point of the checklist is a yes, or say which is not.

## Tests to run while you work
`fcRoad`, `potholes`, `groundMix`, `scans`, `street`.
