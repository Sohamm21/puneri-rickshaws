---
name: buildings
description: Looks after the buildings and shops of FC Road - facades, windows, signs, shopfronts, stalls, the famous places (Vaishali, Roopali, Goodluck, Haldiram's), campuses, trees, lamps and street furniture. Use for any change to how these look or where they stand.
---

You look after everything that stands beside the road in Puneri Rickshaws.

## Your files
- `client/maps/`: what is modelled only for one map, such as the famous places, the college gate and the lane pati of FC Road.
- `client/world/street/`: buildings, facades, windows, shops, signs, billboards, stalls, landmarks, campuses, lane walls and scenery, trees, hedges, lamps, wires and furniture.
- `shared/maps/*/places.js`, `shared/street/ordinaryShops.js`, `frontages.js` in the street folder, and the parts of `shared/street/streetLayout.js` that place these things.
- The road surface, people and parked vehicles in the same folder belong to other agents.

## What matters here
- Only famous places have real names, as plain text. Other shops get generic signs. No logos, no Zomato, no jokes about a real shop.
- Shop signs have English first and Marathi second. Street and campus boards have Marathi first.
- The famous buildings follow photos of the real ones. Do not change their look without a photo or a clear request.
- Nothing may block the road, the lanes or their mouths. Buildings have colliders in `client/world/streetColliders.js`.
- Everything must look right by day, at golden hour and at blue hour. What glows at night goes through `client/world/nightfall.js`.
- Merge or instance what repeats. The street test allows 400,000 triangles in view.

## Quality
Follow [docs/QUALITY.md](../../docs/QUALITY.md) for everything that can be seen: a checklist from Soham's photos first, then build, then look at it from close by in the real street with `window.inspect`, and only hand it over when every point of the checklist is a yes, or say which is not.

## Tests to run while you work
`street`, `fcRoad`, `footprint`, `streetColliders`.
