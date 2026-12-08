# Pop Quiz

Trivia on a big screen; phones join over Wi‑Fi via QR code. Node 20+, no database or accounts.

## Quick start

```sh
npm install
npm start
```

Leave the terminal open.

1. Open **http://localhost:3000/host** on the TV or laptop.
2. Players on the **same Wi‑Fi** scan the QR code (or use **Join address**), pick a name and character.
3. Choose **Sample quiz** → **Start quiz**.

The round auto-advances (question → reveal → scoreboard). **Next** in the corner (or Space / Enter / →) skips ahead. **P** pauses; **End game** (bottom left) jumps to final scores.

Click the host screen once so sound works. M toggles sound; A toggles character animations.

## Customize

```sh
npm run setup
```

Change the title, reveal/scoreboard timings, and question banks. Saves to `data/`. A running server picks up lobby changes; an active game keeps its bank until you’re back in the lobby.

Quick title only: `npm run setup -- --title "Friday Trivia"`

Edit JSON directly:

- `data/config.json` — `title`, `revealSeconds`, `leaderboardSeconds` (use `0` to wait for Next)
- `data/quizzes/<id>.json` — one bank per file; copy `data/quizzes/sample.json` to start

Question types: `single`, `multiple`, `truefalse`, `text`, `number`, `order`, `poll`. See `sample.json` for fields.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Phone won’t connect | Same Wi‑Fi (not guest). On macOS, allow Node through the firewall. |
| Players off Wi‑Fi | `npm run share` (needs [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/): `brew install cloudflared`). New public URL each run; anyone with the link can open `/host`. |
| Wrong QR address | `HOST_IP=192.168.1.20 npm start` |
| Port in use | `PORT=3001 npm start` |

Phones that reload rejoin with their score. Remove someone in the lobby with ✕ on their name.

## Development

```sh
npm run dev      # Vite + live reload; restarts when server.js or lib/ changes
npm test
npm run typecheck
```

Playground (dev only): **http://localhost:3000/playground**

```
client/     React app (host + phone)
server.js   Game logic and Socket.IO
lib/        Questions, storage, characters (shared with client)
data/       config.json and quizzes/
scripts/    setup.js, share.js
```

More detail: `docs/ARCHITECTURE.md`.