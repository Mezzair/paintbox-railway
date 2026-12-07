# Paintbox Railway

A toy train puzzle for the browser. Lay wooden track so every little engine reaches a station flying its colour, coupling and repainting along the way.

## Why this exists

I loved [Trainyard](https://en.wikipedia.org/wiki/Trainyard), Matt Rix's 2010 iOS puzzle game, and wanted to play something like it again. This is my take on its core idea: drag track between stations, mix colours by merging trains, and send everything home at once.

Paintbox Railway has its own name, art, sound and code. It is a fan project, not affiliated with or endorsed by Trainyard or its creator. If you've never played the original, it's worth tracking down.

## How to play

- **Drag** across the board to lay track from a shed to a station.
- **Full steam!** sets the engines off. Every station has to get the colour its flag asks for.
- Engines that meet on the same track at the same moment **couple up and mix their paint**: red + yellow makes orange, yellow + blue makes green, red + blue makes purple, and all three make brown.
- **Paint shops** repaint an engine as it passes through. **Points** send engines alternately down each branch (tap a junction to choose which way the first one goes). **Tunnels** and **scenery** shape where track can run.
- Solve a layout to unlock the next one. There are 24 in all, and progress saves in the browser.

With a keyboard: <kbd>Space</kbd> run or stop, <kbd>P</kbd> pause, <kbd>S</kbd> step one tick, <kbd>1</kbd>–<kbd>5</kbd> speed, <kbd>E</kbd> erase, <kbd>Z</kbd> / <kbd>Shift</kbd>+<kbd>Z</kbd> undo and redo, <kbd>Delete</kbd> clear, <kbd>M</kbd> sound, <kbd>L</kbd> layouts. With a mouse, right-drag erases.

It installs as an app (PWA) and plays offline once loaded.

## Development

```sh
npm install
npm run dev        # Vite dev server
npm test           # engine tests (Vitest)
npm run build      # type-check, then build to .cloudflare/output/v1/
npm run preview    # serve the production build
```

The simulation lives in `src/engine/` with no DOM dependencies. `src/ui/` draws the board on a canvas, plays the sound and handles input, and `src/levels.ts` holds the layouts. The service worker (`public/sw.js`) only registers in production builds.

## Deploying

It's live at **https://trainyard.appoly.io**, served by a Cloudflare Worker with static assets. `cloudflare.config.ts` sets the Worker name (`trainyard`) and the custom domain. To ship a new version:

```sh
npm test
npm run deploy     # cf deploy: builds with Vite, uploads, and routes the domain
```

`cf deploy` runs `vite build` directly, so run `npm run typecheck` first if you've touched types. You need to be signed in with `cf auth login` (or have `CLOUDFLARE_API_TOKEN` set) on the account that holds the domain.

Builds land in `.cloudflare/output/v1/`. They use relative paths, so the same files work on any static host, at a domain root or in a subfolder.
