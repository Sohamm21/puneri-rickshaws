# The film camera

`tools/film/` makes films of the real game, picture by picture with a clock of its own. Nothing of it is in the published page: the game only has small hooks in `client/inspector.js` behind `import.meta.env.DEV`. It starts its own server and its own Chrome without a window. Films and pictures never go into the repository.

- **Look first:** `node tools/film/record.js haggle --out <folder> --stills 0.2,1,1.8 --looks 12` draws single pictures.
- **Check the camera:** `--measure` instead of `--stills` says at which second it jumps or shakes.
- **Record:** `node tools/film/record.js haggle --out <folder>` writes `haggle.mp4`. Two at once need two values of `--port`.
- **Join:** `node tools/film/join.js --clips <folder> --out reel-silent.mp4` puts the clips together and writes `cues.json` beside the film, with the second of every cut and sound. `--only race,breaker` joins a few. `--captions marathi` or `english` puts the titles on it.
- **Sound:** `node tools/film/sound.js --captions marathi --film <silent.mp4> --out <film.mp4>` adds the sound of the whole reel.
- **Action reel:** `node tools/film/action.js --reel <reel-silent.mp4> --clips <folder> --out <film.mp4>` cuts 25 seconds without titles from the finished silent reel and the shots `poster` and `leap`, on the beat of 76 a minute ("Wild Ride").
- **Advertisement:** `node tools/film/ad.js --clips <folder> --out <film.mp4>` cuts 24 seconds about the high beam from single clips, on 140 beats a minute, with its captions, and writes a second film without sound beside it. `--rate 8` makes a small preview. The new shots are `beamHit`, `beamEyes`, `beamChase` and `beamDrift`.
- **Wide pictures:** `--size wide` with `--stills`, for LinkedIn and the web.

| File | What it holds |
| --- | --- |
| `reel.js` | order and length of the shots in beats, and the pictures around each cut |
| `joins.js` | how one shot goes over into the next, and why |
| `cues.js` | what is heard at which second |
| `captions/` | the titles in each language |
| `page/sound/` | the sound: `score.js` says what is heard, `desk.js` plays it, `mixing.js` makes the track |
| `actionPlan.js`, `page/action/` | the cuts of the action reel, and its effects and sound |
| `adPlan.js`, `page/ad/` | the cuts and captions of the advertisement, its look and sound |
| `cuttingRoom.js` | the browser in which `action.js` and `ad.js` cut finished clips |
| `page/shots/` | one file for each shot: places, people, camera, light |
| `page/effects/` | smoke, dust, sparks, litter |
| `people/`, `repairs/` | finer people and trees for a camera from close by |
| `mp4.js` | writes the film; `writeMp4(video, sound)` takes an AAC track as `{ channels, rate, description, samples }` |

A clip has 5 pictures before its shot and 8 after it, for the joins.
