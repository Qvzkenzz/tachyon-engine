# Tachyon

A 2D and 3D engine for the web. You write plain JavaScript, and it draws with WebGPU or WebGL 2, whichever suits the device.

```js
import { create } from './tachyon.js';

const app = await create({ sky: 'morning' });
app.ground({ size: 600, color: '#9cbf73' });
const box = app.box({ at: [0, 1, 0], color: '#ff5a36' });
app.camera.orbit([0, 1, 0], { distance: 9 });
app.update(dt => { box.turnY += dt; });
```

## The editor

![The Tachyon editor](site/editor.jpg)

A black and white game editor that works like Unity, for the browser, iPads and as an app for Windows, Mac and Linux. AIs can build and test games in it through its MCP server.

- **Open it:** https://tachyon-engine.vercel.app/editor.html
- **Download the app:** [Releases](https://github.com/Qvzkenzz/tachyon-engine/releases)
- **How it works:** [`docs/editor.md`](docs/editor.md)

## Use the engine in your own code

Copy the [`tachyon`](tachyon) folder into your project. It holds the built engine, the guide, types, 14 examples and a sample game. Run `npx serve` in it and open the address it prints. The full guide is [`tachyon/GUIDE.md`](tachyon/GUIDE.md).

Using an AI agent? Keep `AGENTS.md`, `CLAUDE.md` and `llms.txt` from that folder in your project, and it will know how to build with Tachyon.

## What's here

| Folder | What it is |
|---|---|
| `tachyon/` | The engine, built and ready to use |
| `src/` | The engine's source |
| `core/` | The C code for the WebAssembly part |
| `editor/` | The editor: `core/` (project format, commands, AI tools), `play/` (runs games), `ui/`, `desktop/` (the app), `cloud/` (the online AI link) |
| `site/` | The website, with the examples, game and editor |
| `bench/` | The speed index: tests, results and page |
| `docs/`, `types/` | The guide, the rules for AI agents, and the types |

`tachyon/` and parts of `site/` are made by the build, so change `src/` or `docs/` instead.

## Build it

You need Node, and Python with `pip install markdown`.

```
npm install
npm run build
```

Only if you change `core/core.c`, run `npm run core` first. That needs clang and lld.

Working on the editor: `npm run dev` builds it and serves the site at http://localhost:4173. `npm test` checks the project format, the commands and the AI tools. `npm run desktop` makes the desktop app for the computer you are on.

## Where it has been tested

Chrome 159, Firefox 155 and WebKit 26.6, the engine inside Safari, on a computer without a graphics card. It has not been checked on many real phones and iPads yet. The site's device check does that in about a minute.

## Licence

MIT. See [`LICENSE`](LICENSE). The physics, mesh and sharpening parts have their own licences in [`docs/third-party.txt`](docs/third-party.txt), and the editor's in [`docs/third-party-editor.txt`](docs/third-party-editor.txt).
