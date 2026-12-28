# Puneri Rickshaws

Multiplayer browser game set in Pune, for mobile and PC. Each player is a rickshawala. Highest earnings after 5 minutes wins.

Full game plan: https://claude.ai/artifact/TZJsgiqxVb3se1ZPCZKRna (private to the owner)

## Status
Step 1, the driving test, is in progress. Done: driving, FC Road with its side lanes, walking people, moving traffic with signals, horn sounds, engine start with smoke, running engine sound with gears, spitting gutka, horn moving traffic, rash delivery riders and bike taxis (no brand names), potholes with suspension, scanned (CC0) road, wall and bark textures. Left: touch controls, phone testing.
Part of step 3 is done early: the landing page (name, horn, create or join a room by code) and the room server. Unique codes, reconnecting, reloads and host changes are handled. Players in a room see and hear each other drive; the server checks every position. The server also runs the traffic and the people who cross, the same for the whole room. Rivals still pass through each other, and people on the footpath differ per page.

## Stack
- JavaScript only. No TypeScript, no React.
- Three.js for 3D, Rapier for physics, plain HTML/CSS for menus and HUD, Vite for dev and builds.
- Colyseus on Node.js for online rooms (from step 3).
- Low-poly models. First load under 15 MB, smooth on budget phones.

## Fixed decisions
- Real players only: no bot rivals. 2-6 players, private rooms joined by code. The game runs traffic, passengers and cops.
- No rain.
- The city map stays the same; passengers, distances, fares, cops and road hazards change every match.

## Rules
- Fare = (base + km * rate) * demand. Starting values: base 30, rate 20 per km.
- Player has 4 seconds to quote. A passenger can reject a high fare; one lower counter-offer, then they leave.
- Chance of accepting at 1x / 1.25x / 1.5x / 2x: kaku 95/40/10/0, late IT employee 95/90/75/45, tourist 95/90/85/65.
- Final minute is rush hour: fares 1.5x, cops leave for chai.
- Crashing: a hard side hit can flip a rickshaw (3 seconds lost, passenger mood drops). Brief protection after a flip.
- Stealing: drive alongside for 2 seconds and quote lower. The rival has 2 seconds to match. If not matched, the passenger decides on saving and mood.
- Each driver is paid their own fare for the share of the trip they drove. No stealing in the last 20% of a trip, a 10-second cooldown on a stolen passenger, and one attempt per rival per passenger.
- Cops: 2 warnings = 10 seconds pulled over, then reset. A warning fades after 60 clean seconds. Offences count only inside a cop's visible zone. In a crash only the attacker is warned.
- A passenger still on board when time ends pays nothing.

## Running
- Needs Node 22.12 or newer.
- `npm run dev` starts the page (port 5173) and the room server (port 2567). `npm start` runs the server alone.
- A hosted page finds its server through `VITE_SERVER_URL` at build time.

## Architecture
- `client/` draws and handles the player's own driving. `server/` decides clock, passengers, fares, steals, crashes and warnings. `shared/` holds config, rules and map data used by both.
- Maps: FC Road is the default and so far the only one. `shared/maps/<id>/` holds what is true for one map (road data, shops, signals, speed breakers), `client/maps/<id>/` its own models, and `shared/street/` and `client/world/street/` build any street from that. Never put a place, name or distance of one map in the general code. [docs/MAPS.md](docs/MAPS.md) says how to add a map.
- Never trust money or results sent by a client.
- Add tests for the money rules.

## Code standards
Production-grade, maintainable and easy to understand.
- One clear job per file and function. Split a file when it starts doing a second job.
- Full, descriptive names; no single-letter shorthands beyond x, y, z, i and dt.
- Gameplay numbers go in `shared/config.js`. Model shape sizes stay beside the shape they describe.
- Reuse `shared/math.js` and `client/geometry.js` instead of repeating maths or mesh code.
- Put a short comment above every new function saying what it is for. Comments inside a function explain why, not what.
- Keep game logic free of rendering code so it can be tested. Add tests for new logic.
- `npm run check` (lint, formatting, tests, build) must pass before every commit.

## Agents
Each part of the game has its own agent in `.claude/agents/`: `buildings`, `vehicles`, `roads`, `physics`, `people`, `lighting` (sun, sky, lamps, shadows, reflections and mood), `multiplayer` (menus, on-screen buttons, rooms and the server), `ideas` (suggests what is next) and `judge` (scores the running game on looks, movement, physics and its numbers). Sounds belong to the main session.
- Give a task to the agent whose part it is. Small changes can be done directly.
- Agents that change files stay within their own. If something else has to change, they say so in their report. Two agents never work on the same file at once.
- `ideas` and `judge` change nothing. After a change that can be seen or felt, `judge` checks it. The main session passes its feedback to the agents it names, and they fix what must be fixed, once. `judge` looks again only at those fixes, and only if they were big. Then stop, whatever the scores are, and tell Soham what is still open. More rounds only if Soham asks.
- Save tokens: no agent for small changes, one check for several finished parts together, and never the same check twice. An agent that fails twice at the same thing stops and reports it.
- Be fast: Soham finds 15 minutes per task too long. Aim for about 5. The main session does anything that needs only a few files itself, and gives an agent one clear job with a short brief: the main thing first, extras only if Soham asks. An agent looks in the browser at most twice (before and after, about 3 pictures), measures only what the task is about, runs only the tests of the files it changed, and hands over what works instead of polishing. The main session does the full check and the last look, so agents do not repeat them.
- Agents never commit, push, download anything, or start or stop the dev server. The main session runs `npm run check` on the combined result.
- Reports are short: what changed, what was tested, and what is still wrong.

## Build order
1. Driving test: FC Road-style stretch, one rickshaw, two-wheel tilt, traffic, potholes, horn, keyboard and touch
2. Trips and fares
3. Online rooms
4. Crashing, stealing, cops, rush hour
5. Voices, sounds, result card, phone performance
6. Launch

## Tone
Jokes target everyone: drivers, passengers, cops and roads. Original voice lines only; no film clips. Only famous places (Vaishali, Roopali, Goodluck and the like) keep their real names, as plain text; every other shop gets a generic sign (Soham's decision, 27 December 2026); no real logos or copied sign designs. Vaishali, Roopali, Haldiram's and Goodluck are modelled on photos of the real buildings (`client/maps/fcRoad/`). Never joke at a real shop's expense.

## Still open
Final name, first area (FC Road and Deccan suggested), language mix, swearing.

## Full context
Read this before planning or coding:
@docs/CONTEXT.md
