import { createBuildings } from '../street/buildings.js';
import { createNearbyOnly } from '../street/nearbyOnly.js';
import { createShops } from '../street/shops.js';
import { createSigns } from '../street/signs.js';
import { planRouteBuildings } from './plots.js';
import { createRouteLandmarks } from './landmarks.js';
import { createRoadCheck } from './roadCheck.js';
import { placeRouteShops } from './shops.js';
import { createRouteWalls } from './walls.js';

export { planRouteBuildings };

// Walls further than this beside a road get no ledges and balconies.
const DETAILED_WALL_DEPTH = 9;
// Metres from which ledges, parapets and water tanks are drawn. Beyond that they are lost in the haze.
const DETAIL_DISTANCE = 100;
// Metres from which shopfronts are drawn. Their signs can be seen from further away.
const SHOP_DISTANCE = 110;

// Leaves out the small parts of buildings that are far away. `group` is what createBuildings returns,
// where they are in groups of their own.
function hideFarDetails(group) {
  for (const details of group.children.filter(({ isGroup }) => isGroup)) {
    group.remove(details);
    group.add(createNearbyOnly([...details.children], DETAIL_DISTANCE));
  }
  return group;
}

// Leaves out shopfronts that are far away. `group` is what createShops returns, with a group for each
// stretch of shops, and goods that see to it themselves.
function hideFarFronts(group) {
  const stretches = group.children.filter(({ isGroup }) => isGroup);
  const meshes = [];
  for (const stretch of stretches) {
    stretch.traverse((object) => object.isMesh && meshes.push(object));
    group.remove(stretch);
  }
  return group.add(createNearbyOnly(meshes, SHOP_DISTANCE));
}

// The buildings and shops beside the roads around the main road, and the walls in front of them.
export function createRouteBuildings(map) {
  const plans = planRouteBuildings(map);
  const isRoadNear = createRoadCheck(map);
  const places = placeRouteShops(map, plans);
  // createBuildings asks how far away the road is, and only cares whether that is close.
  const anyRoad = {
    nearest: (x, z) => ({
      offset: isRoadNear(x, z, DETAILED_WALL_DEPTH) ? 0 : Infinity
    })
  };
  const group = hideFarDetails(createBuildings(plans, anyRoad, []));
  group.add(
    createRouteWalls(map, [...plans, ...map.buildings], places),
    createRouteLandmarks(map, plans)
  );
  if (places.length > 0) {
    const shops = createShops(places);
    group.add(hideFarFronts(shops.group), createSigns(shops.signs));
  }
  return group;
}
