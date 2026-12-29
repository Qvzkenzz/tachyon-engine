# The Tachyon editor

Make 2D and 3D games in a black and white editor that works like Unity, on a computer or an iPad. AIs can work in it too, with the same checked commands as you.

- **On the web:** https://tachyon-engine.vercel.app/editor.html. Games are kept in your browser. On an iPad, open it in Safari and choose Share, then Add to Home Screen.
- **As an app:** Windows, Mac and Linux, from [Releases](https://github.com/Qvzkenzz/tachyon-engine/releases). Games are ordinary folders in Documents/Tachyon, and it works without the internet.

The app has no paid certificate, so the first start asks if you trust it. Windows: More info, then Run anyway. Mac: open it once, then go to System Settings, Privacy & Security and choose Open Anyway.

## If you know Unity

| Unity | Here |
|---|---|
| Hierarchy, Inspector, Project | Left, right and bottom panels |
| Scene and Game view | The middle. Play switches it to the game, and the editor keeps running, so you can watch and change values live |
| GameObject, Component | Object, component. Press Add component in the Inspector |
| Prefab | Drag an object from the left panel into Assets. Change one copy, then Apply or Revert |
| C# script | A small JavaScript class, checked while you type |
| Animation window | Animation tab. Press record and move things |
| Terrain, NavMesh, Particle System, Cinemachine follow camera | Terrain, Nav Agent, Particles, and the camera that comes with a Character Controller |
| Package Manager, Asset Store | Ready-made: 31 prefabs and 24 scripts |
| Build | Export: a website for any host, such as Netlify, Vercel or itch.io, or one single file that opens with a double-click |

## Keys

| Key | What it does |
|---|---|
| W, E, R | Move, turn, size |
| Q | Hand: look around |
| Hold the right mouse button + W A S D | Fly |
| F | Look at the selection |
| Ctrl + D, Del | Duplicate, delete |
| Ctrl + G | Group |
| Ctrl + P | Play or stop |
| Ctrl + K | Find anything: an object, an asset, a command |
| Ctrl + J | Ask the AI |
| Ctrl + Z, Ctrl + Shift + Z | Undo, redo |

On a Mac, use Cmd for Ctrl. With fingers: a tap picks, one finger looks around, two fingers move the view and zoom, and holding opens a menu. Number boxes take sums, such as `2.5*3`.

## Scripts

```js
// Turns round, and gives a point when the player touches it
export default class Coin {
  speed = 90; // 0 to 360, degrees a second

  update(dt) { this.object.turnY += rad(this.speed) * dt; }
  hit(other) {
    if (other !== this.game.player) return;
    this.game.state.score = (this.game.state.score || 0) + 1;
    this.object.remove();
  }
}
```

Values at the top show up in the Inspector, and the comment sets their limits. The editor suggests names as you type and marks mistakes before you play. An endless loop is stopped and reported, not frozen.

## Working with an AI

Every AI gets the same eight tools (AI apps outside the editor also get `games`: list your games, open one, or make a new one):

| Tool | What it does |
|---|---|
| `see` | Reads the scene, an object or a script |
| `change` | Runs a list of commands: add, set, remove, prefabs, looks, animation, world |
| `code` | Writes or edits one script |
| `try` | Plays the game at high speed by script and reports what happened |
| `look` | Takes a picture |
| `blender` | Makes a detailed 3D model, by running a script in Blender without its window |
| `undo` | Takes its own changes back |
| `help` | Reads the manual |

A list of commands runs completely or not at all. A wrong name, a missing object or a script with a mistake is refused, with the reason and the closest right name, so an AI corrects itself instead of breaking the game. It is still an AI: it can misunderstand you. Everything it does can be undone.

**In the desktop app.** Menu, Connect an AI app. The app runs an MCP server on your own computer, and shows what to paste for Claude Code, the Claude desktop app, Cursor, VS Code and others. For Claude Code it is one line:

```
claude mcp add --transport http tachyon http://127.0.0.1:4747/mcp --header "Authorization: Bearer YOUR-KEY"
```

Only programs on your computer that have the key can use it.

**On the web.** The same menu makes one private address for all your games that works in any AI that takes a remote MCP server. Changes show up in the open editor at once. AIs work on the game you have open, and follow you when you open another one. Whoever has the address can change your games, so treat it like a password. "Turn off" ends it. Playing and taking pictures needs the editor open.

**3D models with Blender.** An AI can write a Blender script, and the finished model lands in Assets. In the desktop app it uses the free [Blender](https://www.blender.org) on your computer (4.2 or newer): turn it on under Connect an AI app. On the web it runs on a server with a daily limit, and needs the AI link. Scripts can't use files or the internet: they are checked first, and on the web each one also runs on a machine of its own that is thrown away. The check on your own computer is not a perfect wall, so only turn it on for an AI you trust.

**Inside the editor.** Press AI and use your own key for Claude, ChatGPT, Gemini, or any server that speaks the OpenAI way, such as Ollama.

**Without any account.** AI panel, Copy and paste: copy the text into any AI chat, then paste its answer back.

## A game as a folder

The desktop app saves this, and "Save as a file" on the web is the same in a zip. It is made for Git and for editing by hand: the app notices changes made by other programs at once.

```
project.json            name, first scene, settings
scenes/Main.json        the world and the objects of one scene
prefabs/Coin.json
scripts/Coin.js
materials.json
animations.json
files/                  models, pictures and sounds
AGENTS.md               the rules for AIs that edit the folder directly
```

## Good to know

- On the web, games live in this browser on this device. Save important ones as a file.
- Checked in Chrome, and in Safari's engine at iPad size, on a computer without a graphics card. It has not been checked on many real devices yet.
- The online link is for the game's data: models, pictures and sounds stay in your browser.
- To run your own copy of the online link, see [`editor/cloud`](../editor/cloud/README.md).
