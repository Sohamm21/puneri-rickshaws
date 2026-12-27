import RAPIER from '@dimforge/rapier3d-compat';

// Where vehicles wait while they are off the road.
const OUT_OF_THE_WAY = { x: 0, y: -60, z: 0 };

// Solid boxes that follow the traffic. They move the way the simulation says and push rickshaws,
// but are never pushed back.
export function createTrafficColliders(world, traffic) {
  const boxes = traffic.vehicles.map((vehicle) => {
    const { halfWidth, halfHeight, halfLength } = vehicle.size;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0)
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfWidth, halfHeight, halfLength).setFriction(0),
      body
    );
    return { vehicle, body, wasAway: true };
  });

  // Call once per physics step, after the traffic has moved and before world.step().
  return function update() {
    for (const box of boxes) {
      const { vehicle, body } = box;
      if (vehicle.isAway) {
        if (!box.wasAway) body.setTranslation(OUT_OF_THE_WAY, true);
        box.wasAway = true;
        continue;
      }
      const { x, z, yaw } = traffic.getPlacement(vehicle);
      const place = { x, y: vehicle.size.halfHeight, z };
      const rotation = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
      if (box.wasAway) {
        // Jumps straight there, or it would sweep everything on the way along with it.
        body.setTranslation(place, true);
        body.setRotation(rotation, true);
      } else {
        body.setNextKinematicTranslation(place);
        body.setNextKinematicRotation(rotation);
      }
      box.wasAway = false;
    }
  };
}
