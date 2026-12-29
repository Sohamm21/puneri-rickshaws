# When a piece of work is good enough

For every agent that changes something that can be seen. Soham judges the result by looking at it from close by in the game, next to a photo of the real thing. So do the same before you hand it over. "It runs and the tests pass" is not finished.

## 1. Before you build
- Open every picture that Soham sent. Write down 5 to 8 features that make the real thing recognisable, such as "tail lamps wrap round the corner, with a darker red ring and a white part" or "a step where the bumper begins". This is your checklist.
- Look at the thing as it is now, from close by.
- If the way it is built cannot give those features, change the way it is built. Do not add patches to a method that has failed.

## 2. Build in this order
1. The outline and the proportions, right from every side.
2. The large shapes with real depth: edges, steps, recesses. Something that sticks out or lies deeper in the real thing must do so here too. A flat patch in another colour is not geometry.
3. Materials that differ clearly: paint, glass, plastic, metal, skin, cloth.
4. Small lines and dirt. Straight lines must be straight: draw them into a texture if the mesh is too coarse to carry them.

## 3. Look at it closely
`npm run dev` is already running. After you press Drive, the console has a camera for this:
```js
inspect.parkedCar(6, { angle: 150, distance: 4 }); // 0 in front, 90 its left side, 180 behind
inspect.vehicle('car', 0, { angle: 180, distance: 5, height: 1.2 }); // follows it
inspect.place({ x, z, yaw }, { distance: 3, height: 1.6 });
inspect.measure(); // triangles and draw calls, with shadows
inspect.stop();
```
Look from the front, the side, behind and at an angle, at 3 to 5 m, and once from the player's seat. Do it by day and at blue hour. A test scene of your own does not count.

## 4. It is not finished while you see any of these
- lines that zigzag, wobble or stop halfway
- a large surface without any edge, line or change of material
- lamps, windows or signs that look like stickers
- corners on something that is round in reality
- things that float, cut through each other, flicker or show gaps
- all copies alike
- anything on your checklist that somebody who does not know about it would miss

Fix what you find and look again. Up to three rounds of looking and fixing are fine. If it is still not right after that, say so plainly.

## 5. What you hand over
- Your checklist, each point with yes or no, and what you saw.
- What is still worse than the photo, first and in plain words. Never call it done if you have not seen it in the game.
- What changed, which tests ran, and triangles before and after.
