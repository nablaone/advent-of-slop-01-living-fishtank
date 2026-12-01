# Living fishtank

Day 1 of [Advent of AI Slop](https://advent-of-slop.quesma.com), December 2026.

Live: https://nablaone.github.io/advent-of-slop-01-living-fishtank/

![The tank](public/preview.png)

A small aquarium that runs on its own. Fish school with others of a similar colour, graze on the plants, breed
when well fed, pass their colour, size and speed on to their young with small mutations, grow old and die. The dead
sink and feed the plants, the plants feed the fish. Days turn into nights, and at night the fish slow down and
settle low.

- Click the water to drop food.
- Click a fish to follow it: name, generation, age and hunger.
- Tap the glass to scare them, add a new fish, or run time at 3× or 10×.

The ecosystem is in `src/sim.ts` (no DOM, runs headless), the drawing and controls in `src/main.ts`. Plain
TypeScript and Canvas 2D, no other packages.

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build
```
