# Maps

FC Road is the default map and so far the only one. The rest of the code builds a street from whatever map it is given.

| Folder | What is in it |
| --- | --- |
| `shared/maps/index.js` | List of maps, `DEFAULT_MAP_ID` and `loadMap(id)` |
| `shared/maps/fcRoad/` | What is true only for FC Road: `index.js` (start, end, first position), `places.js` (shops, campuses, signals, speed breakers, heaps), `mapData.json` (roads and buildings from OpenStreetMap), `osm.js` (which road to import), `routes.js` (the roads around it), `routePlaces.js` (what stands along each of those), `routeData.json` (their lines and buildings from OpenStreetMap) |
| `client/maps/fcRoad/` | Models that stand only there: Vaishali, Roopali, Goodluck, Haldiram's, the college gate, the lane pati |
| `shared/street/` | Works out any street from a map: road, lanes, kerbs, parking, potholes, litter |
| `client/world/street/` | Draws any street |
| `shared/street/routes.js`, `routeLayout.js` | Work out the roads around the main road: width, kerbs, walls, junctions, trees, lamps, parking |
| `client/world/routes/` | Draws those roads, their buildings, shops and people |

## Adding a map

1. Make `shared/maps/<id>/osm.js` with the OpenStreetMap number and name of the main road.
2. Run `npm run import-map -- <id>`. It writes `mapData.json`.
3. Write `places.js` and `index.js`, like those of FC Road. Every list in `places` may be left out: `createMap.js` has the full set.
4. Add the map to `MAPS` in `shared/maps/index.js`.
5. If a shop has `hasOwnBuilding` or a campus has `hasArch`, model it in `client/maps/<id>/` and add it to `client/maps/index.js`. `tests/maps.test.js` checks that none is missing.
6. Run `npm run paint-pictures`. It paints the ground of every map once and saves it in `public/painted/`, because a phone needs seconds for it. Run it again after every change to a road, its lanes or its potholes: `tests/paintedPictures.test.js` fails until then. With `?paint` in the address, a page paints everything itself, to try something out.

`createGame` takes the `mapId`. Nothing in the menus or the rooms chooses one yet. All players in a room will need the same map, so the server has to pick it.

## Roads around the main road

These are optional. The player can drive on them, and they lead back to the main road. The code calls them routes, and has them in `map.network`.

1. List them in `ROUTE_PLANS` in `shared/maps/<id>/routes.js`: an id, a kind (`highway`, `avenue`, `main`, `street` or `lane`, with their widths in `ROUTES` in `shared/config.js`), a name and the points they pass through. With `overrun` a road goes on for so many metres beyond its last junctions, up to barricades.
2. Run `npm run import-routes -- <id>`. It writes `routeData.json`. To import again, delete that file first.
3. Say in `routePlaces.js` what stands along each of them: shops, homes, hotels or a college, and how many trees, parked vehicles and people. A famous place there goes in the `landmarks` of its route, as in `tests/routeLandmarks.test.js`: a name on a building of the map (`signWidth`), or a gate (`gateWidth`).
4. Set `openEnds` in `index.js` if a route starts at an end of the main road, and add a lane that has to reach a route to `LANE_JOINS` in `places.js`.

`tests/routes.test.js` checks that every route can be reached and that no wall has a gap.

The traffic drives round trips over these roads, listed in `trips.js`: the roads one after the other, with `+` along them and `-` against them, and how many vehicles of each kind go there. The last road has to lead back to the first. A trip with `isThrough` only has the main road: they come in beyond one closed end and leave beyond the other. `TRIP_LANES` names the lanes that carry on as a route. `TRIPS` in `shared/config.js` says where the lanes are on each kind of road. `tests/trips.test.js` checks that a car stays on the tar in every turn. A map without trips has traffic on its main road only.

Signals, people who cross and passengers are only on the main road so far.

## Still the same for every map

- One main road, one-way towards the end, with side lanes.
- The widths in `STREET` in `shared/config.js`.
- The amount of traffic in `TRAFFIC` on a map without trips, however long the road is.
