# MH12

The name since 29 December 2026, with the line आम्ही बाराचे below it (both Soham's decision). The folder, the repository and the keys of saved settings keep the old one, puneri-rickshaws.

Multiplayer browser game set in Pune, for mobile and PC. Each player is a rickshawala. Highest earnings after 5 minutes wins.

Full game plan: https://claude.ai/artifact/TZJsgiqxVb3se1ZPCZKRna (private to the owner)

## Status (31 December 2026)
- **Done, street and driving:** FC Road with its side lanes, three times of day, moving traffic with signals, rash delivery riders and bike taxis (no brand names), people walking and crossing, potholes and speed breakers with suspension, accidents with vehicles and people, horns that move traffic, engine and horn sounds, spitting gutka, chase view and driver's view (V) with a working dashboard.
- **Done, rooms:** a drawn landing page (our own SVGs, no pictures of the game; a morning street in natural colours and a plain card in the black, yellow and white of the number plate, because Soham found outlines and stripes too cartoonish, and an orange sky like AI (30 December 2026)), rooms with unique codes, reconnecting, reloads and host changes. Players see and hear each other drive. The server runs the traffic, the signals and the people who cross, the same for the whole room, and checks every position and crash.
- **Done, bike:** a bike taxi to drive when practising alone or in Bike vs Auto Mafia, with a passenger behind the rider, falls, and a rider who gets up and climbs back on. Only hard crashes knock it down, about 45 km/h straight into a wall. The rider puts his feet down at a stop and paddles the bike back in reverse. Q lets its फटाका silencer bang (an auto driver spits with Q): fire and black smoke, people cover their ears, traffic clears the way and car alarms go off. Three bangs, then it has to cool down. In a room the others see and hear it too. Passengers do not mind it yet.
- **Done, map:** FC Road from Cafe Goodluck to Shirole Road, with one loop beside it: Agarkar Road, Lane No. 3 and the lane beside Westside. Soham cut the map to this on 28 and 29 December 2026, because players hardly met on a bigger one: ask before adding roads. All other lanes are dead ends of about 100 m. Every end is closed across its whole width with barricades, and FC Road also with a tin hoarding, with nothing behind it. The loop has buildings, shops, trees, lamps, parked vehicles and people on the footpaths, and passengers, but no signals or crossing people yet. Traffic drives round the loop, and along FC Road from one side lane to another: it appears and leaves at the barricades of the lanes, never close to a player. A round mini map shows the roads and waiting passengers, and the way to the destination once a passenger is aboard. M opens the full map with names, and N mutes.
- **Done, drift:** Space with steering slides the auto or bike round a corner, with tyre marks and a screech. Other players do not see the marks yet.
- **Done, loading:** the street loads quietly behind the menu, in small steps that never freeze the page. Whoever starts before it is ready sees a loading screen. In a room the match begins once everybody has loaded, or after a minute at the latest.
- **Done, realism:** in the evening shops, boards and stalls throw light on the footpath, and vehicles have head lamps and brake lights and are more in number. Windows show rooms, balconies are lived in, stalls have sellers and customers, leaves and litter move, and the road is worn where wheels run. A view stays around 400,000 triangles at most, so look at that before adding more.
- **Done, second mode, first two steps:** the host chooses Autos or Bike vs Auto Mafia in the lobby, the server draws the two teams for each match, and the loading screen shows them. Bikes drive in rooms, and the others see them fall. Each team has a target, a board shows who leads in percent, and the result says which team won. The black smoke of a bike slows autos down. Passengers get on and off a bike quicker, but only to look at: the trip starts at the pickup in any case.
- **Done, phone result:** small screens get a result of their own, with everybody behind "All players". The table is for computers. The lobby and the loading screen are still cluttered or cut off on a phone held sideways.
- **Done, touch controls:** on touch screens forward and back are on the left, steering on the right with one arc of upper beam, horn and spit (or bang) above it, the right arrow a little higher than the left as the thumb moves, and a touch beside an arrow or at the edge of the phone still counts, icons without words, and the view beside the speaker. The ranking is two lines there, the leader and yourself (Soham's decision, 1 January 2027). Braking in a turn slides, so there is no drift button (Soham's decision, 29 December 2026). A tap on the mini map opens the full map, and only that one names the destination. Everything over the street is one family: round, thin, half clear buttons and dark bars for clock, trip, target and messages (`client/ui/touch.css`). Leave is an icon and asks first (`client/ui/leaveQuestion.js`). The credit of OpenStreetMap, which its licence asks for, stands only on the home screen. Not yet tried on a real phone.
- **Done, music:** the home screen plays 40 seconds of "Dhol And Neon" by kaazoom (Pixabay, chosen by Soham on 29 December 2026), from the first touch until the player leaves it. The lobby and the match have no music.
- **Done, online:** the page is on Cloudflare Pages at mh12.bhatakgo.com and the room server on Google Cloud Run. Only Soham deploys, by hand, see docs/DEPLOY.md. Google Analytics counts visits and matches of players who allow it.
- **Done, number plates:** everybody chooses the second line of their plate beside their name (MH 12 stays). It is on the front and back of their auto or bike, and the others see it.
- **Done, garage:** in the menu everybody chooses one of six predefined autos and one of six bikes (`shared/looks.js`), with different paint, shapes and helmets, but the same size and speed (Soham's decision, 30 December 2026). The auto can carry a large text of 24 characters across its back window, straight, diagonal, arched or in a wave, and a small line of 30 below it. The window stays visible. Any text is allowed. The card on the landing page and the garage share one scale of type and gaps, the variables in `client/ui/menu.css`, and neither ever scrolls. Electric ones have a green plate. Everybody in the room sees all of it, and it is saved in the browser. Not yet tried on a phone.
- **Done, full screen:** on Android the bars of the browser go away when a player creates, joins or drives. An iPhone only allows it for a game on its home screen (Share, Add to Home Screen), and a popup says so once. Not yet tried on real phones.
- **Done, sounds for the room:** a chat button while driving (C on a computer) opens a menu of ten short sounds. Everybody in the room hears the chosen one and sees who played it. A player can play one every 5 seconds, and a new one cuts off the one before. They are clips that Soham chose on 29 December 2026 as free to use, an exception to the rule about original voice lines.
- **Done, passengers' voices:** passengers shout in Marathi when the bike falls, at a crash, a speed breaker taken too fast, a pothole hit hard, somebody run over, smoke, gutka, a price that is too high, a refusal, a tip and horns. Horns, smoke, gutka and the upper beam have several lines, picked at random (`client/match/passengerVoices.js` decides, `client/audio/passengerVoiceSound.js` plays). Made with ElevenLabs, one recording for each speaker with all lines in it (Soham's decision, 31 December 2026). One voice at a time. Only the driver hears them.
- **Done, players collide:** autos and bikes hold, push and knock down each other in rooms, and whoever drives over a fallen bike climbs over it. The thrown rider and passenger get up and jog back at a natural pace.
- **Done, speed that builds up:** the auto is quickly at 50 km/h and the bike at 63, and a clean run takes them on to 60 and 72 within about 10 seconds (it was more than 20 until 1 January 2027, when Soham found the auto slow). The bike stays about a fifth faster, and above 72 it turns too wide. Potholes, braking and hard turns cost that extra speed for about 10 seconds; a gentle bend costs nothing.
- **Done, gutka on bikes:** in Bike vs Auto Mafia an auto driver has 3 spits to his right and refills them by stopping at one of the two paan stalls on FC Road, a green leaf on the map. A hit covers the screen of the biker for 7 seconds; R, or a button on touch screens, wipes it off in 4 goes. The server checks the hit. Not yet tried on a phone.
- **Done, settings on a computer:** a gear button, or Esc, opens sound, the keyboard controls and Leave match. The match goes on behind it. Touch screens keep their own buttons.
- **Done, leaving:** the others read "X left the match". Nobody new can join a match that has begun; whoever lost the connection can come back to their own place.
- **Done, slow connection:** nobody loses their place in a match because of a bad line (Soham's decision, 31 December 2026). The seat stays until the match ends, the page keeps trying ("Slow connection…", "Connection lost. Trying to reconnect…", `client/network/lineWatch.js`, `server/seats.js`), and the others read "Offline" in the ranking. In the lobby and at the result it is kept for 2 minutes. Not yet tried on mobile data.
- **Done, target when alone:** practising alone has a random target for each match, rupees or trips within 3, 4 or 5 minutes, about 30% more than a simple driver manages (Soham's decision, 1 January 2027; `GOAL` in the config, `shared/match/goal.js`). A board shows how far it is and whether the player is behind. Reaching it ends the match (Soham asked for it on 30 December 2026).
- **Done, last seconds:** in a room large words over the street say when 30 seconds are left, and the last 10 are counted down. They tick, also for somebody alone (`MATCH.countdown`).
- **Done, fare talk:** the words while a fare is settled are one conversation (`client/ui/fareTalk.js`): each line answers the price before it, and drivers speak too. Messages about a lost passenger say first what happened.
- **Done, brake lights:** the lamp glass of autos and bikes lights up with the pedal, and on rivals by their speed.
- **Done, billboards:** drawn as printed, worn flex on steel frames (`client/world/street/billboardPictures.js`), because Soham found flat boards too cartoonish.
- **Done, how to play:** the rules of both modes and the controls in one dialog (`client/ui/howToPlay.js`), opened from the landing page, the lobby and the settings while driving. The texts take their numbers from the config (`howToPlayTexts.js`). Touch screens have no button for it while driving. Not yet tried on a phone.
- **Done, graphics settings:** High, Medium, Low or an own mix (shadows, surfaces, view distance, sharpness, street detail), in the settings of the menu and while driving, without reloading (`QUALITY` in the config, `client/quality.js`). Auto is the default: a phone draws a small test picture on its graphics chip before the street is built, and the time picks the level (`client/speedTest.js`; the limits come from a Galaxy S8 and one laptop only), and after a slow drive it takes one level lower at the next visit. High has to keep looking as it did before the settings existed. `?quality=low` in the address forces a level for a test.
- **Done, bus stops:** two city buses drive from Limaye Path to Shirole Road and halt for about 5 s at two stops on the west side, Wadeshwar and Fergusson College, where people wait (`BUS_STOP`, `BUS_SHELTER`, `shared/traffic/busStops.js`). Nobody gets on yet.
- **Done, famous places:** Goodluck, Vaishali, Roopali and Haldiram's have rooms to look into, lit in the evening (`client/world/street/litRooms/`).
- **Done, running over a waiting passenger:** they fall, and never get on with that driver again; the others can still pick them up (`client/world/passengers/runOver.js`). Slowly, they step aside.
- **Done, passengers who give up:** the first passengers of a match wait at random places near the start, and whoever nobody comes for walks off along the footpath after 45-75 s (`PASSENGERS.patience`, `findWayHome` in `client/world/passengers/walkAway.js`; Soham's decision, 1 January 2027). Their sign blinks for the last 10 s, and the time stands still while a free driver is within 30 m.
- **Done, getting off:** passengers only get off a vehicle that stands. At the destination it stays braked for about half a second to a second, until their foot is on the road (`isHolding` in `client/world/passengers/transfer.js`); whoever cancels stays on the seat until the next stop. Whoever walks off goes round the autos and bikes of players, and falls if one hits them fast.
- **Done, horns against passengers:** a horn within 8 m costs the passenger of a rival 6 of 100 mood, once a second at most, and more than 3 honks in 6 seconds cost the own one 5 each (`HONKING`, `honk` in `shared/match/match.js`; Soham's decision, 1 January 2027). Not inside a team. The bang of a bike does nothing like that.
- **Done, upper beam:** F, or a button on touch screens, flashes the upper beam for 0.8 s, then it needs 10 s. It blinds rivals within 25 m, 2 s from the front and 1 s through the mirrors, not inside a team and not through buildings; the server decides who. The third flash within 45 s blows the bulb, and the next one takes 30 s (`UPPER_BEAM`, `shared/upperBeam.js`, `server/upperBeam.js`, `client/world/upperBeams.js`, `client/ui/glare.js`; Soham's decision, 1 January 2027). The glare never flickers. Not yet tried on a phone.
- **Done, room news and awards:** everybody else reads it when somebody runs a person over or loses a passenger (`client/ui/roomNews.js`), and each player in a room gets one award after the match (`AWARDS`, `shared/match/awards.js`, words in `client/ui/awardList.js`).
- **Done, series:** whoever is the first to win 2 matches in a room is Pune cha Raja, with RAJA on their number plate until somebody else wins a series (`SERIES`, `shared/series.js`). With teams the whole team gets the win, and a draw counts for nobody.
- **Done, sharing:** a link to the game shows a picture on WhatsApp, Instagram and others (`public/share.jpg`, the tags in `index.html`), and the lobby has a WhatsApp button on phones and tablets only (Soham's decision, 1 January 2027). Not yet tried on a real phone.
- **Done, speed display:** on a computer pictures a second, and in a room the ping, beside the buttons at the top right.
- **Done, slow phones:** a Galaxy S8 drives on Low at about 40 pictures a second by day and 25 in the evening, and loads in about 25 s (before: 7, and more than a minute). What stands still is merged into few objects, only collision shapes near the player take part in the physics, and the pictures of the ground are painted beforehand: run `npm run paint-pictures` after changing how the road, the potholes or the parked vehicles are painted. The screen stays on while somebody drives.
- **In progress:** the match itself. Clock, passengers, fares, money and result work in rooms, tried with several pages on one computer and with a phone and a computer in one room; no full match with real people yet.
- **Not built:** stealing, cops. Tried on one real phone over a cable (Galaxy S8, 31 December 2026), never on an iPhone or mobile data. People on the footpath and knocked-over parked vehicles differ per page.

## Stack
- JavaScript only. No TypeScript, no React.
- Three.js for 3D, Rapier for physics, plain HTML/CSS for menus and HUD, Vite for dev and builds.
- Colyseus on Node.js for online rooms (from step 3).
- Low-poly models. First load under 15 MB, smooth on budget phones.

## Fixed decisions
- Real players only: no bot rivals. 2-6 players, private rooms joined by code. The game runs traffic, passengers and cops.
- No rain.
- No animals on the street (Soham's decision, 29 December 2026).
- Two modes on the same street: most money wins, and Bike vs Auto Mafia.
- The city map stays the same; passengers, distances, fares, cops and road hazards change every match.

## Rules
- Fare = (base + km * rate) * demand. Starting values: base 30, rate 20 per km.
- A passenger who gets off with a mood above 85 of 100 gives a tip of 20 rupees (`PASSENGERS.tip`; Soham's decision, 31 December 2026, instead of no tips).
- Two players in the mode for money (Soham's decision, 30 December 2026): one passenger waits at a time, about equally far from both, and trips are 130-260 m instead of 250-420 m. Whoever has lost that passenger gets another one.
- Player has 5 seconds to quote. Too slow means that passenger is lost to them for good (Soham's decision, 29 December 2026). A passenger can reject a high fare; one lower counter-offer, then they leave.
- Chance of accepting at 1x / 1.25x / 1.5x / 2x: kaku 95/40/10/0, late IT employee 95/90/75/45, tourist 95/90/85/65.
- Open bargaining, only in the mode for money (Soham's decision, 30 December 2026): when two or more drivers stand beside one passenger, everybody sees the lowest price, and they take turns of 3 seconds to go 15% or 30% lower or give up, down to 0.6x of the fair fare. Whoever gives up or says nothing loses that passenger for good. The passenger still decides on the last price. In Bike vs Auto Mafia quotes stay secret.
- Final minute is rush hour: fares 1.5x, cops leave for chai.
- Crashing: a hard side hit can flip a rickshaw (3 seconds lost, passenger mood drops). Brief protection after a flip.
- Stealing: drive alongside for 2 seconds and quote lower. The rival has 2 seconds to match. If not matched, the passenger decides on saving and mood.
- Each driver is paid their own fare for the share of the trip they drove. No stealing in the last 20% of a trip, a 10-second cooldown on a stolen passenger, and one attempt per rival per passenger.
- Cops: 2 warnings = 10 seconds pulled over, then reset. A warning fades after 60 clean seconds. Offences count only inside a cop's visible zone. In a crash only the attacker is warned.
- A passenger still on board when time ends pays nothing.
- A passenger has a mood from 100 to 0, and gets off without paying at 0 (Soham's decision, 30 December 2026). Everything adds up: potholes by their depth (12-30), crashes by how hard they are (12-35), smoke or gutka (30) and every second too late (1.5). After 4 seconds without trouble it rises by 1.5 a second while the vehicle moves and is not late. No count of potholes or clouds. Running somebody over still ends the trip at once.

### Bike vs Auto Mafia
Details and what was not chosen: docs/CONTEXT.md, section 13.
- Two random, equal teams: autos and bike taxis. With 3 or 5 players the bikes get the extra one.
- Autos need an amount of fares, bikes a number of trips. First to the target wins; otherwise the closest one, in percent, after 5 minutes. Starting values: 500 rupees for each auto and 5 trips for each bike in the team (5 instead of 4 is Soham's decision, 30 December 2026).
- Bikes are faster. An auto that hits one hard knocks it down: the trip is lost, it comes back after 3 seconds and cannot be hit for another 3. A light touch only makes it wobble.
- Gutka stains a biker's view, and tapping a key wipes the visor. An auto has 3 spits and refills them at a paan stall. The passenger of the bike loses 30 of 100 mood, and nobody can hit the same biker again for 8 seconds.
- Two autos side by side can close the road.
- The bang of a bike (Q) leaves a cloud of black smoke behind it. An auto that drives into it gets a black windscreen and loses a third of its speed for 3 seconds, and its passenger loses 30 of 100 mood. Then the same auto is safe for 8 seconds.
- Passengers get on and off a bike about twice as fast.
- Bikes can knock down each other too, also in their own team (Soham's decision, 30 December 2026): from behind at about 47 km/h more, an auto at 35.
- Limits on ramming: only a hard hit from the side or behind counts, the auto loses most of its speed too, and it cannot knock down the same bike again for 20 seconds. In the last 20% of a trip a fallen bike keeps its passenger.

## Running
- Needs Node 22.12 or newer.
- `npm run dev` starts the page (port 5173) and the room server (port 2567). `npm start` runs the server alone.
- A hosted page finds its server through `VITE_SERVER_URL` at build time. docs/DEPLOY.md says how to put both online: Google Cloud Run and Cloudflare Pages.

## Architecture
- `client/` draws and handles the player's own driving. `server/` decides clock, passengers, fares, steals, crashes and warnings. `shared/` holds config, rules and map data used by both.
- Rooms: Colyseus over WebSocket. `server/MatchRoom.js` is the room and `server/roomStreet.js` its street, which runs `shared/traffic/` and `shared/people/`. Pages get the street in small binary messages (`snapshot.js`, `crosserSnapshot.js`) and fill the gaps in `client/network/`. Alone, the page runs the same shared code itself, without a server.
- Whoever hits a vehicle or a person sees it at once; the server checks it and tells the others.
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
Each part of the game has its own agent in `.claude/agents/`: `buildings`, `vehicles`, `roads`, `physics`, `people`, `lighting` (sun, sky, lamps, shadows, reflections and mood), `multiplayer` (menus, on-screen buttons, rooms and the server), `mobile` (everything on phones and tablets, iOS and Android), `ux` (how every screen looks and how clear it is, one style, nothing cartoonish or AI-looking), `film` (reels, trailers and pictures of the game, with its own film camera in `tools/film/`; only when Soham says so, 31 December 2026), `ideas` (suggests what is next) and `judge` (scores the running game on looks, movement, physics and its numbers, and whether a match is a fair and exciting contest). Sounds belong to the main session.
- Give a task to the agent whose part it is. Small changes can be done directly.
- Agents that change files stay within their own. If something else has to change, they hand that part to the agent it belongs to, with a short brief: what is needed, why, and in which files (Soham's decision, 30 December 2026). An agent that cannot reach another one puts the brief in its report, and the main session passes it on. Nobody hands a part back and forth, and two agents never work on the same file at once.
- `ideas` and `judge` change nothing. After a change that can be seen or felt, `judge` checks it. The main session passes its feedback to the agents it names, and they fix what must be fixed, once. `judge` looks again only at those fixes, and only if they were big. Then stop, whatever the scores are, and tell Soham what is still open. More rounds only if Soham asks.
- Save tokens: no agent for small changes, one check for several finished parts together, and never the same check twice. An agent that fails twice at the same thing stops and reports it.
- Quality first: Soham was not happy with what agents handed over (29 December 2026). Whatever can be seen follows [docs/QUALITY.md](docs/QUALITY.md): a checklist from the photos, a close look in the real street, and up to three rounds of fixing by the agent itself. The main session looks at it from close by too, before Soham hears that it is done.
- Be fast with everything else: the main session does anything that needs only a few files itself, and gives an agent one clear job with a short brief: the main thing first, extras only if Soham asks. An agent measures only what the task is about and runs only the tests of the files it changed. The main session does the full check, so agents do not repeat it.
- Agents never commit, push, download anything, or start or stop the dev server. The main session runs `npm run check` on the combined result.
- Soham wants to know what an agent is doing (30 December 2026): it sends the main session one plain line at each new step, when it finds something wrong and when it hands a part over, and the main session passes that on. The brief of every agent says so.
- Reports are short: what changed, what was tested, and what is still wrong.

## Build order
1. Driving test: FC Road-style stretch, one rickshaw, two-wheel tilt, traffic, potholes, horn, keyboard and touch
2. Trips, fares, clock and result (in progress)
3. Online rooms (done, not yet tried on phones)
4. Players bumping into each other (done), then Bike vs Auto Mafia, stealing, cops
5. Voices, sounds, result card, phone performance
6. Launch

## Tone
Jokes target everyone: drivers, passengers, cops and roads. Original voice lines only; no film clips. Only famous places (Vaishali, Roopali, Goodluck and the like) keep their real names, as plain text; every other shop gets a generic sign (Soham's decision, 27 December 2026); no real logos or copied sign designs. Vaishali, Roopali, Haldiram's and Goodluck are modelled on photos of the real buildings (`client/maps/fcRoad/`). Never joke at a real shop's expense. The five patya on the loading screen are Soham's own choice, word for word, and the only place with brand names (29 December 2026).

## Still open
Language mix, swearing.

## Full context
Read this before planning or coding:
@docs/CONTEXT.md
