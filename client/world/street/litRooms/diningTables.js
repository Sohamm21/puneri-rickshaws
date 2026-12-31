import { createRoomPerson, getChairPlace } from './roomPeople.js';
import { createDiningChair, createDiningTable, createMeal } from './roomShapes.js';

// How far a plate lies from the middle of the table towards its guest.
const PLATE_DISTANCE = 0.2;

// Tables with their chairs, meals and guests, standing on `floor`. Each table is { x, z, chairs, guests }: `chairs` are
// quarters round the table, and each guest is { turn, kind, shirt, pose } on one of them. `table` has the sizes and looks
// for createDiningTable and `chair` those for createDiningChair.
export function createDiningTables(tables, { floor, table, chair }) {
  return tables.flatMap((spot) => {
    const { x, z, chairs, guests = [] } = spot;
    const top = floor + table.top + 0.018;
    return [
      ...createDiningTable(spot, floor, table),
      ...chairs.flatMap((turn) =>
        createDiningChair(getChairPlace(spot, turn), floor, chair)
      ),
      ...guests.map(({ turn }) => {
        const yaw = (turn * Math.PI) / 2;
        return createMeal(
          x + Math.sin(yaw) * PLATE_DISTANCE,
          top,
          z + Math.cos(yaw) * PLATE_DISTANCE,
          yaw
        );
      }),
      {
        person: guests.map((guest) =>
          createRoomPerson({ ...guest, ...getChairPlace(spot, guest.turn) }, floor)
        )
      }
    ];
  });
}
