import { schema, t } from '@colyseus/schema';

// The look of a player's vehicles, as in shared/looks.js.
export const LookState = schema({
  auto: t.string(),
  bike: t.string(),
  text: t.string(),
  textStyle: t.string(),
  bottomText: t.string()
});

// What every player in a room can see about one of them.
export const PlayerState = schema({
  name: t.string(),
  // The number of shared/numberPlates.js on their vehicle.
  plate: t.string(),
  // Chosen before they came in, and the same until they leave.
  look: t.ref(LookState),
  horn: t.string(),
  // One of shared/vehicles.js, drawn anew for each match.
  vehicle: t.string(),
  isConnected: t.boolean(),
  // Whether their vehicle is there for the others. It is taken away while they are gone for longer.
  isOnStreet: t.boolean(),
  // Whether their page has loaded all that the mode of the room needs.
  isReady: t.boolean(),
  // Where they drive, in the whole numbers of shared/moves.js, and by whose clock.
  time: t.uint32(),
  x: t.int32(),
  z: t.int32(),
  yaw: t.int16(),
  speed: t.int16(),
  steer: t.int8(),
  tilt: t.int16(),
  // How often they have sounded their horn. After 255 it starts again at 0.
  horns: t.uint8(),
  // The same for the bangs and falls of a bike, and which side it last fell to: 1 for right, -1 for left.
  bangs: t.uint8(),
  falls: t.uint8(),
  fallSide: t.int8(),
  // The same for an auto that drove into the smoke of a bike.
  smokes: t.uint8(),
  // How often an auto driver has spat gutka.
  spits: t.uint8(),
  // How often they have flashed their upper beam.
  flashes: t.uint8(),
  // How many matches they have won since somebody last got the title, and whether they have it, as in shared/series.js.
  wins: t.uint8(),
  isChampion: t.boolean()
});

// Colyseus sends changes to this to everybody in the room.
export const RoomState = schema({
  phase: t.string(),
  hostId: t.string(),
  timeOfDay: t.string(),
  // One of shared/modes.js.
  mode: t.string(),
  players: t.map(PlayerState)
});
