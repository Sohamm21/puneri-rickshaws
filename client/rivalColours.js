// One for each of the other players. They differ from the yellow and orange of the passengers.
export const RIVAL_COLOURS = ['#5cc8ff', '#7ee08f', '#e58cff', '#ffffff', '#ff8fb1'];

// Gives each of the other players a colour, the same on the map and above their vehicle. Returns a function that
// adds `colour` to players as listed by roomConnection.js. Everybody keeps theirs while they are in the room, also
// when somebody else leaves.
export function createRivalColours() {
  const colours = new Map();
  return (players) => {
    const ids = new Set(players.map(({ id }) => id));
    for (const id of colours.keys()) if (!ids.has(id)) colours.delete(id);
    return players.map((player) => {
      if (!colours.has(player.id)) {
        const taken = new Set(colours.values());
        const free = RIVAL_COLOURS.find((colour) => !taken.has(colour));
        colours.set(player.id, free ?? RIVAL_COLOURS[0]);
      }
      return { ...player, colour: colours.get(player.id) };
    });
  };
}
