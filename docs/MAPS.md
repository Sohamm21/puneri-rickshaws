# Maps

FC Road is the default map and so far the only one. The rest of the code builds a street from whatever map it is given.

| Folder | What is in it |
| --- | --- |
| `shared/maps/index.js` | List of maps, `DEFAULT_MAP_ID` and `loadMap(id)` |
| `shared/maps/fcRoad/` | What is true only for FC Road: `index.js` (start, end, first position), `places.js` (shops, campuses, signals, speed breakers, heaps), `mapData.json` (roads and buildings from OpenStreetMap), `osm.js` (which road to import) |
| `client/maps/fcRoad/` | Models that stand only there: Vaishali, Roopali, Goodluck, Haldiram's, the college gate, the lane pati |
| `shared/street/` | Works out any street from a map: road, lanes, kerbs, parking, potholes, litter |
| `client/world/street/` | Draws any street |

## Adding a map

1. Make `shared/maps/<id>/osm.js` with the OpenStreetMap number and name of the main road.
2. Run `npm run import-map -- <id>`. It writes `mapData.json`.
3. Write `places.js` and `index.js`, like those of FC Road. Every list in `places` may be left out: `createMap.js` has the full set.
4. Add the map to `MAPS` in `shared/maps/index.js`.
5. If a shop has `hasOwnBuilding` or a campus has `hasArch`, model it in `client/maps/<id>/` and add it to `client/maps/index.js`. `tests/maps.test.js` checks that none is missing.

`createGame` takes the `mapId`. Nothing in the menus or the rooms chooses one yet. All players in a room will need the same map, so the server has to pick it.

## Still the same for every map

- One main road, one-way towards the end, with side lanes.
- The widths in `STREET` in `shared/config.js`.
- The amount of traffic in `TRAFFIC`, however long the road is.
