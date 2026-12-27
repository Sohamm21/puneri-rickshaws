import { ROOM } from '../shared/config.js';
import { createGameServer } from './createGameServer.js';

const port = Number(process.env.PORT) || ROOM.serverPort;
await createGameServer().listen(port);
console.log(`Rooms are open on port ${port}`);
