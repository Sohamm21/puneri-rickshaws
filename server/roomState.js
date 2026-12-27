import { schema, t } from '@colyseus/schema';

// What every player in a room can see about one of them.
export const PlayerState = schema({
  name: t.string(),
  horn: t.string(),
  isConnected: t.boolean()
});

// Colyseus sends changes to this to everybody in the room.
export const RoomState = schema({
  phase: t.string(),
  hostId: t.string(),
  timeOfDay: t.string(),
  players: t.map(PlayerState)
});
