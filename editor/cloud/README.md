# The online AI link

The web version of the editor can hand out a private MCP address, so any AI app can edit the open game over the internet.
This folder is the server for it. The desktop app does not need it: it has its own server on the computer.

How it works: the server keeps one copy of the game. AI apps change that copy with the same checked commands as the
desktop app, and every open editor hears about it at once. Playing the game and taking pictures needs an open editor,
because that is where the game runs.

## Set it up on Supabase (free plan is enough)

1. Run `schema.sql` in the SQL editor of a project. It adds four tables that start with `tachyon_`, and nothing but the
   function below can read them.
2. Build the function with `npm run build`, then put `editor/cloud/dist/index.js` online as an Edge Function called
   `tachyon` with **JWT checking off** (`verify_jwt = false`). It has its own keys: each person's link is a secret address.
3. Put a file called `cloud.json` next to `editor.html`:

   ```json
   {
     "api": "https://YOUR-PROJECT.supabase.co/functions/v1/tachyon",
     "live": "https://YOUR-PROJECT.supabase.co",
     "key": "YOUR PUBLISHABLE KEY",
     "link": "https://YOUR-PROJECT.supabase.co/functions/v1/tachyon/mcp/"
   }
   ```

   The publishable key is meant to be public. Without this file the editor simply says the online link is not switched on.

## Good to know

- One address covers every game in an editor, and follows the open one. Whoever has it can change those games. "Turn off" in the editor ends it for good.
- Limits, so that a free database can't fill up: 1.5 MB for a game without its pictures and sounds (the starter games are
  under 0.03 MB), the last 150 changes of each game, 90 AI calls and 240 editor calls a minute for each game, 40 new games
  an hour from one place, and 200 MB for everything together. Links nobody used for 30 days are cleared.
- It suits you and a group of friends on a free plan. If many people use it, give it a project of its own.
- Pictures, sounds and 3D models stay in the browser. AIs see their names and sizes, not the files.
- To run it somewhere else, write another `store` and `shout` like the ones in `supabase.js`. `server.js` does the rest.
