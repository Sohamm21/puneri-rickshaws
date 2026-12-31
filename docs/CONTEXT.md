# Project context

Handover from the planning chat on 26 December 2026. It replaces the chat history.
**[Soham]** = the owner asked for it; do not change without asking. **[Suggested]** = proposed during planning and not objected to; tune freely.

## 1. The idea
- [Soham] A Pune-themed rickshaw web game for mobile and PC browsers. Somewhat realistic, but light enough for the web.
- [Soham] Themes: arrogant rickshaw drivers, rash driving, traffic, potholes, people's civic sense, and memes in the spirit of Delivery Kalesh.
- [Soham] Multiplayer and timed. The rickshawala with the most money wins, by doing more trips or getting better fares.
- [Suggested] What sets it apart from Delivery Kalesh is fare haggling and passenger stealing, not just the Pune map.

## 2. Match
- [Soham] Real players only. No bots.
- [Soham] No rain.
- [Suggested] 5 minutes, 2-6 players, private rooms joined by code.
- [Soham, 29 December 2026] The clock starts once the engines run.
- [Suggested] Trips of 30-45 seconds, about 5-6 per player.
- [Suggested] Final minute is rush hour: fares 1.5x and cops leave for chai, so last place can still win.
- [Suggested] A passenger still on board at zero pays nothing. Part payment is the alternative; not confirmed.

## 3. Fares and haggling
- [Soham] The recommended fare is distance x rate. Passengers may reject a fare that is too high.
- [Suggested] fare = (base + km * rate) * demand. Base 30, rate 20/km. Example: 2 km = 70; at 1.3x demand = 91. Game values, not official Pune fares.
- [Suggested] 4 seconds to quote. After a rejection, one lower offer, then the passenger leaves.
- [Suggested] The driver can also refuse a passenger and drive off.
- [Soham, 31 December 2026] A passenger with a mood above 85 at the end gives a tip of 20 rupees. (Before: no tips.)
- [Suggested] If two rickshaws reach one passenger, both quote secretly and the lower quote is considered first.

| Chance of accepting | 1x | 1.25x | 1.5x | 2x |
| --- | --- | --- | --- | --- |
| Puneri kaku | 95% | 40% | 10% | 0% |
| Late IT employee | 95% | 90% | 75% | 45% |
| Tourist | 95% | 90% | 85% | 65% |

Mood drops with potholes, crashes and delays. It affects how easily the passenger can be stolen.

## 4. Crashing and stealing
- [Soham] Players can crash into each other and take rivals' passengers by quoting a lower amount.
- [Suggested] Crash effect depends on speed and angle. A hard side hit flips the rickshaw: 3 seconds lost, large mood drop, then brief protection.
- [Suggested] A light bump only annoys the passenger. Head-on hits hurt both rickshaws.
- [Suggested] Players can also block rivals or use the horn to push traffic into their path.
- [Suggested] Steal: drive alongside for 2 seconds, quote lower, rival has 2 seconds to match. If unmatched, the passenger decides on saving and mood.
- [Suggested] Payment split by share of trip driven. A 200 passenger switching to a 150 offer at 40% progress pays the first driver 80 and the thief 90.
- [Suggested] No stealing in the last 20% of a trip, 10-second cooldown on a stolen passenger, one attempt per rival per passenger.

## 5. Cops
- [Soham] Cops stand at signals and other places. Two warnings = a 10-second punishment.
- [Suggested] Offences count only inside a cop's visible zone: jumping a signal, wrong side, footpath, crashing into someone (attacker only).
- [Suggested] Warnings reset after a punishment and fade after 60 clean seconds. Red lights last 12 seconds (Soham found 6 too short).
- [Suggested] The clock runs during punishment and the passenger can be stolen. A good excuse saves 2-3 seconds; a bad one adds 2.

## 6. Dynamic city
- [Soham] Cops, passengers, distances and amounts are fully dynamic.
- [Suggested] The road map stays fixed. Everything on it is generated each match and is the same for all players. Cops move every 60-90 seconds, with a whistle first.
- [Suggested] Fair start: everyone begins a similar distance from a passenger. Cops never appear right on top of a player.
- [Suggested] Hazards and events: potholes (some shallow, some tip the rickshaw), unmarked speed breakers, jams, metro barricades, cows, Ganpati processions, VIP convoys.
- [Suggested] Demand rises where many passengers wait and few rickshaws are near. One or two jackpot trips per match are announced to all.
- [Suggested] Generate the starting setup from a seed, for a daily challenge and reproducible bugs.

## 7. Driving, look and humour
- [Suggested] Two-wheel tilt on hard turns, a horn that moves traffic, and a "Maaj" boost filled by near misses and rash driving.
- [Suggested] Controls. PC: WASD or arrows, Space brake, E horn, Q spit gutka (all [Soham]), Shift boost, 1-4 to quote. Mobile, landscape: steer buttons, auto-accelerate, brake, horn, boost, tap to quote.
- [Suggested] Stylised low-poly 3D. Put the realism into handling, traffic, signs and sound.
- [Suggested] Areas: FC Road and Deccan first, then the Peths, Swargate, Koregaon Park, Hinjewadi.
- [Suggested] Later passengers: a student with 20 rupees, a family of seven, someone who gives wrong directions with full confidence.
- [Suggested] Civic sense jokes: wrong-side scooters, pedestrians on phones, double parking, spitting from bus windows.
- [Suggested] Later upgrades bought with earnings: LED lights, louder horns, seat covers, back-of-rickshaw slogans.
- [Suggested] Lines: "Tikde nahi jaanar", "Sutte nahit", "Meter band aahe", "Saheb, pahilyandach zala!". Sarcastic Puneri patya on loading and result screens.
- [Suggested] Shareable result card: "Refused 14 passengers, hit 32 potholes, Maaj level: Sadashiv Peth".
- Jokes target everyone. Original voice lines only; no film clips. [Soham, 27 December 2026] Only famous places (Vaishali, Roopali, Goodluck and the like) keep their real names, as plain text; other shops get generic signs. No real logos.

## 8. Tech
- [Soham] JavaScript, not TypeScript.
- [Suggested] Three.js, Rapier, Vite, plain HTML/CSS for menus and HUD, Colyseus on Node.js. No React: few screens, and the game loop should not go through it.
- [Suggested] No database until leaderboards or accounts exist. First load under 15 MB.

```
client/   main.js, world/, rickshaw/, input/, network/, ui/, audio/
server/   index.js, MatchRoom.js, systems/ (passengers, fares, steal, cops, crashes)
shared/   config.js (all numbers), rules.js (money rules), map.js
tests/    rules.test.js
```

The browser runs the player's own driving and drawing. The server owns the clock, passengers, fares, steals, crash results, warnings and money, and checks every message.

| Client sends | Server replies |
| --- | --- |
| move: position, speed, angle | rivals' positions |
| quote: passenger, amount | accepted, rejected or outbid |
| hit: who, how hard | damage, mood drop or flip |
| stealOffer: rival, amount | alert to rival, 2 seconds to match |
| matchPrice | passenger stays at the lower fare |
| excuse: line chosen | punishment cut or extended |

Send positions about 15-20 times a second and smooth rivals in between. Biggest risk: two rickshaws crashing over slow mobile data. Test it on two real phones as soon as rooms work.

## 9. Build order
1. Driving test. Done when driving feels good on phone and PC.
2. Trips and fares. Done when a solo test run works from start to final score.
3. Online rooms, 2 players then 6. Done when 6 people see the same result.
4. Crashing, stealing, cops, rush hour.
5. Voices, sounds, patya, result card, phone performance.
6. Launch: domain, invite links, test with friends. Later: more areas, matchmaking, daily challenge, leaderboards.

## 10. Hosting and cost (checked 26 December 2026)
- [Soham] Wants it free where possible. All libraries are free.
- Website: Cloudflare Pages free plan.
- Game server for testing: Render free. It sleeps after 15 idle minutes and takes about a minute to wake.
- Game server for launch: about $7 a month. Consider an Indian region such as DigitalOcean Bengaluru for lower delay; measure from real phones first.
- Domain: a .in costs roughly 616 rupees a year plus GST. Check the renewal price.

## 11. Reference: Delivery Kalesh
- Free 3D Bengaluru scooter game by Nilesh Bhandari (nlsbhh), at deliverykalesh.in. 2-6 player rooms by code or invite link, or bots.
- A fan site says it uses Three.js, Cannon.js and Colyseus. Not confirmed by the creator.
- Take inspiration only. Do not copy its code, art, names or brands.

## 12. Status and open questions
- Nothing is built yet. Next: step 1.
- Open: first area, Marathi/Hindi/English mix, swearing or an optional unfiltered mode.
- The folder is inside OneDrive. node_modules may slow syncing or lock files; moving it to something like C:\Projects would avoid that.
- Soham is on Windows and uses Antigravity IDE. He prefers short answers, and wants fewer permission questions.

## 13. Second mode: Bike vs Auto Mafia (decided 28 December 2026)
Two teams, autos and bike taxis, compete on the same street. The first mode, where the most money wins, stays.
- [Soham] Players are shared out equally and at random. With 3 or 5 players the bikes get the extra one, because they are weaker.
- [Soham] Autos have to reach an amount of fares, bikes a number of trips. Bikes have the advantage in trips, autos in power. It is timed.
- [Soham] Bikes are faster than autos.
- [Soham] An auto that hits a bike hard knocks it down. A light touch only makes it wobble. A bike that falls loses its trip, comes back after 3 seconds and cannot be hit for another 3.
- [Soham] Gutka that hits a biker stains their view. They tap a key to wipe the visor and see again sooner. An auto has 3 spits and refills them at a paan stall.
- [Soham] Two autos side by side can close the road.
- [Soham] In both modes: a passenger cancels the trip after several potholes, or at once if their driver runs somebody over.
- [Suggested] The first team to reach its target wins, for example 1,500 rupees for the autos and 12 trips for the bikes. Otherwise the team closest to its target wins when 5 minutes are over.
- [Suggested] A passenger cancels at the 3rd pothole that is hit hard.
- Not chosen for now: shortcuts for bikes, cops called on autos, a union strike, jackpot trips, a double last minute, autos taking over the passenger of a fallen bike.
- No real brand names: "bike taxi" on screen and in the code.

Decided on 29 December 2026, because the bikes were too weak:
- [Soham] Bikes need something that slows an auto down. It is the black smoke of the फटाका silencer: see CLAUDE.md for the numbers, which are [Suggested].
- [Suggested] Quick pickups for bikes, limits on ramming, and a safe passenger near the end of a trip.
- [Suggested] Targets grow with the team: 500 rupees for each auto and 4 trips for each bike. [Soham, 30 December 2026] 5 trips for each bike.
- Not chosen: kicking mirrors, turning off the key of an auto, and dropping barricades, which nobody can carry on a bike.

Build order for it: clock, passengers and trips; players bumping into each other; a bike to drive; teams, spit on the visor and choosing the mode in the lobby.
