# Living fishtank

Day 1 of [Advent of AI Slop](https://advent-of-slop.quesma.com), December 2026.

Live: https://nablaone.github.io/advent-of-slop-01-living-fishtank/

![The tank](public/preview.png)

A small aquarium that runs on its own. Fish school with others of a similar colour, graze on the plants, breed
when well fed, pass their colour, size and speed on to their young with small mutations, grow old and die. The dead
sink and feed the plants, the plants feed the fish. Days turn into nights, and at night the fish slow down and
settle low.

A gang of five moray eels lives in the tank too. They swim in depth, from far behind the plants to right up
against the camera. They hunt fish, mostly at night, leave a cloud of blood, and the fish flee when one comes close.
Every half minute or so, one rises out of the dark to the camera. The tank goes black around it and it stares at
you with glowing eyes. Then it hits the glass: jaws open across the whole screen, its second jaw shoots out of its
throat (real morays have one), the screen shakes and flashes red, and the glass cracks. Turn the sound on and click
anywhere first; browsers only play sound after a click. Open the page with `#closeup` at the end of the address to
start with one.

- Click the water to drop food.
- Click a fish to follow it: name, generation, age and hunger.
- Don’t press calls a moray to the camera.
- Sound on / off switches the drone, slam and screech, all synthesized in the browser.
- Tap the glass to scare them, add a new fish, or run time at 3× or 10×.

The ecosystem is in `src/sim.ts` and `src/moray.ts` (no DOM, runs headless), the drawing in `src/main.ts` and
`src/moray-draw.ts`, the sound in `src/sound.ts`. Plain TypeScript,
Canvas 2D and Web Audio, no other packages.

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build
```
