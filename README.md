# Paintbox Railway

A puzzle game about a wooden toy train set. You lay track so each little engine reaches the station flying its colour, and engines can couple up and mix their paint on the way.

**[Play it in your browser at trainyard.appoly.io](https://trainyard.appoly.io)**

It's free, has no ads or sign-up, and works on phones, tablets and computers. Once it has loaded you can add it to your home screen and play offline.

![A Paintbox Railway board with red, yellow and blue engines running on curved wooden track](public/og.png)

## How to play

Drag across the board to lay track from a shed to a station, then press "Full steam!" to set the engines off. Each station flies a flag, and it only accepts an engine painted that colour.

Engines that land on the same piece of track at the same moment couple up and mix their paint. Red and yellow make orange, yellow and blue make green, red and blue make purple, and all three make brown. Paint shops repaint any engine that passes through them.

Points send engines down each branch in turn; tap a junction to choose which way the first engine goes. Tunnels and scenery limit where you can lay track.

There are 24 layouts. Solving one unlocks the next, and your progress is saved in your browser.

If something goes wrong, the game tells you why: an engine ran off the end of the track, reached the wrong station, or a station was left waiting. Tap the board to go back to building.

### Keyboard shortcuts

| Key | Does |
| --- | --- |
| <kbd>Space</kbd> | Run or stop |
| <kbd>P</kbd> | Pause or resume |
| <kbd>S</kbd> | Step one tick |
| <kbd>1</kbd> to <kbd>5</kbd> | Speed |
| <kbd>E</kbd> | Erase on or off |
| <kbd>Z</kbd> / <kbd>Shift</kbd>+<kbd>Z</kbd> | Undo / redo |
| <kbd>Delete</kbd> | Clear the track |
| <kbd>M</kbd> | Sound on or off |
| <kbd>L</kbd> | Layouts |

With a mouse, dragging with the right button erases.

## Why I made it

I loved [Trainyard](https://en.wikipedia.org/wiki/Trainyard), Matt Rix's 2010 puzzle game for iPhone, and wanted to play something like it again. Paintbox Railway is my version of its central idea: draw track between stations and mix colours by merging trains.

The name, art, sound and code here are my own. This is a fan project, and it isn't affiliated with or endorsed by Trainyard or its creator. If you've never played the original, it's worth tracking down.

## Running it yourself

You'll need Node.js. Then:

```sh
npm install
npm run dev        # Vite dev server
npm test           # engine tests (Vitest)
npm run build      # type-check, then build to .cloudflare/output/v1/
npm run preview    # serve the production build
```

The game rules live in `src/engine/` and don't touch the page, so they're easy to test. `src/ui/` draws the board on a canvas and handles sound and input, and `src/levels.ts` holds the layouts. The offline service worker (`public/sw.js`) only registers in production builds.

The build is a plain static site with relative paths, so you can host it anywhere, at a domain root or in a subfolder.

## Deploying

The live site runs on Cloudflare Workers with static assets. `cloudflare.config.ts` sets the Worker name and custom domain. To ship a new version:

```sh
npm run typecheck
npm test
npm run deploy     # cf deploy: builds with Vite, uploads and updates the domain
```

`cf deploy` runs `vite build` directly and skips the type-check, which is why it's listed separately above. You need to be signed in with `cf auth login`, or have `CLOUDFLARE_API_TOKEN` set, on the Cloudflare account that holds the domain.
