# Not a Creature Was Stirring

**Play: https://luxipux.github.io/advent-of-slop-23-seasonal-thing/**

It is almost Christmas, you are in bed in the attic, and you have a flashlight. The night only passes while your eyes
are closed. IT also only moves while your eyes are closed. When you look, IT is standing somewhere in the room, dressed
as one of your own things. The thing looks perfectly normal. Its shadow has arms.

Made for day 23 of [Advent of AI Slop](https://advent-of-slop.quesma.com/day/23/), "Seasonal Thing". A round takes two
or three minutes. Best in the dark, with headphones. There is a face and a loud noise in it, and a switch that makes
both of them softer.

![An attic bedroom at Christmas, lit by a flashlight. The shadow of the rocking horse has two long arms](public/preview.png)

## How to play

1. **Close your eyes.** Hold Space or the button with the eye. A short tap keeps them closed until the next one.
2. **Listen.** Every step sounds from where IT is. You also see it as rings in the dark and read it as words. The house
   creaks too, to help.
3. **Open your eyes and look at the shadows.** Point the flashlight with the mouse, a finger or the arrow keys.
4. **Accuse the thing** whose shadow has arms: click it, tap it, or press Enter. If you are right, IT leaves by the
   window. If you are wrong, you apologise to a teddy bear and the battery pays for it.
5. **Get to 06:00.** Look too much and the battery dies. Look too little and IT reaches the pillow.

**Slow phone?** "Flat view" swaps the 3D attic for a paper one, also in the middle of the night, and remembers your
choice. The 3D code is not even downloaded while you stay there.

At the end you get the notes IT took about you. They are made of what you really did that night. Then the page asks with
whom you would like to share it first, and wraps this very night, with their name on the presents.

## What is real and what is not

- The shadow is not a drawing. In the 3D attic the arms are really there, invisible, and only the light sees them.
  That is why the shadow bends where the wall meets the roof and moves when the flashlight does.
- IT does not cheat much. It takes one step at a time and wears something about as far away as it has walked. It
  does remember what you stared at, and prefers the things you did not check. All of that is in `src/sim.ts`.
- The moon in the window has the phase it has tonight.
- The sleep data is yours, stays in your browser and is forgotten when you close the page. A shared link holds the
  number of the night and a first name, both after the `#`, so they are never sent to a server.
- The rules were tuned with bots that sleep in the attic thousands of times (`node tools/balance.ts`). The one who never
  looks and the one who only guesses never see the morning. The one with human reflexes gets there in about 85 nights of
  100, the clumsy beginner in about 60. They are bots, not test subjects, so your own nights may be worse.

## Sources

- Drawn with [Three.js](https://threejs.org/) (MIT licence).
- The letters are [IM Fell English](https://fonts.google.com/specimen/IM+Fell+English) by Igino Marini, from
  [Fontsource](https://fontsource.org/fonts/im-fell-english) (SIL Open Font License 1.1, see `public/OFL.txt`).
- The title and the first line of the poem come from
  [A Visit from St. Nicholas](https://en.wikisource.org/wiki/A_Visit_from_St._Nicholas) (1823, public domain). The rest
  of that poem is much more relaxed.
- No outside models, pictures or sounds. The attic, the fur, the wood and the quilt are made in code, and the sounds are
  made with the Web Audio API.

## How it was made

- **Brainstorm, design, rules, 3D, sound, checks and publishing:** Claude Opus 5.6.
- **Review of the plan before the build, and of the first shadows:** Claude Sonnet 5.6, as a second agent. It asked how
  you can tell whose arms they are, and there is now a test for that.
- **Agent:** Claude Code, running in OpenBot.
- **Tokens:** the number was not recorded, so it is not given here.

## Development

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm test     # the night, the balance, whose arms they are, the links and the report
pnpm build    # typecheck and build to dist/
node tools/balance.ts   # who sees the morning, without graphics
```

Add `?flat` to the address to start in the paper attic. It is also what you get without WebGL. The night is in
`src/sim.ts` and knows nothing about the picture. The two pictures are in `src/view/`.
