# BattleUltimate

A browser-based 3D multiplayer shooter: jetpack arcade combat meets tactical gunplay on a tropical military island. It runs on Android phones and desktop browsers, with nothing to install for players.

**[Play now in your browser](https://claudejatin1.github.io/Minimilitia/)** (solo and online)

**Modes:** Team Deathmatch, Free For All, Mini Militia Arena, Battle Royale, Squad Royale, private rooms with a code.
**Offline:** the same match code runs inside the browser, so solo games against bots work without a server.

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer.

```bash
npm install
npm run build
npm start          # http://localhost:3000
```

For development with live reload, run `npm run dev`. It starts the game server on port 3000 and the page on port 5173. `npm test` runs the simulation and server tests.

## Play from another phone

1. Put both devices on the same Wi-Fi and run `npm start`.
2. The terminal prints an address such as `http://192.168.1.20:3000`. Open it on the phone.
3. On one device choose **Multiplayer → Create room**. On the other, enter the room code, or open the invite link copied from the lobby.

If the phone cannot connect, allow Node.js through the computer's firewall for port 3000. To play over the internet, deploy the server as below, or use a tunnel such as `cloudflared tunnel --url http://localhost:3000`.

## Deploy

One Node service hosts both the page and the multiplayer server on one port, using WebSockets at `/ws`.

- **Render:** open <https://render.com/deploy?repo=https://github.com/claudejatin1/Minimilitia>. `render.yaml` holds the settings.
- **Docker:** `docker build -t battleultimate . && docker run -p 3000:3000 -v bu-data:/data battleultimate`
- **Any Node host:** build with `npm ci --include=dev && npm run build`, start with `npm start`.

GitHub Pages can host only the static page. Solo play works there. Pages serves the committed `play/` folder, so run `npm run build:pages` and commit the result after changing the game. For online play it connects to `wss://battleultimate.onrender.com`, set in `client/js/net/Connection.js`. To use another server, build with `VITE_SERVER_URL=wss://your-server.example.com`, or enter the address under **Multiplayer**.

Free Render services sleep when idle, so the first visit can take about a minute, and their disk is wiped on restart. Player accounts live in `DATA_DIR/accounts.json`: attach a persistent disk and point `DATA_DIR` at it if you want them to survive.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 3000 | HTTP and WebSocket port |
| `DATA_DIR` | `./data` | Where accounts are stored |
| `MAX_ROOMS` | 30 | Rooms per process |
| `MAX_PER_IP` | see `server/server.js` | Connections per address |
| `TRUST_PROXY` | off (on when Render is detected) | Read the client address from the proxy header |

Loot odds are in `shared/combat/items.js`, weapon stats in `shared/combat/weapons.js`, and match rules in `shared/sim/modes.js`.

## Controls

**Touch:** tap a gun card or the switch button to change guns, and tap the prompt near a gun to pick it up. Left thumb moves (push far up to sprint), right side looks, buttons for everything else. The fire button also turns the view while held. Every button can be moved, resized or hidden under **Settings → Controls → Edit layout**. Left-handed mode, gyroscope aiming, aim assist and auto fire are options.

**Keyboard and mouse:** WASD, mouse, left click fire, right click aim, Space jump, F jetpack, Shift sprint, C crouch or slide, Z prone, R reload, 1 2 3 weapons, G throwable, H heal, E interact, Tab inventory, M map, P scoreboard, T chat, V shoulder, B fire mode, Esc pause.

## How it is built

```
shared/   Code that runs on both sides: maps, physics, movement, weapons, vehicles, bots, match rules, protocol
server/   Express + WebSocket host, accounts
client/   Three.js renderer, prediction, HUD, menus, audio, offline worker
tools/    Asset generators and the headless browser driver used for checks
tests/    Simulation and server tests
```

The server simulates at 30 Hz and sends compact binary snapshots at 15 Hz. Clients send inputs, never results: position, fire rate, ammunition and hits are all decided by the server. The client predicts its own movement and corrects it against the server. Other players are drawn 130 ms in the past, and the server rewinds targets by up to 350 ms when it checks a shot.

See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) for what is finished and what is not, and [CREDITS.md](CREDITS.md) for asset licences.
