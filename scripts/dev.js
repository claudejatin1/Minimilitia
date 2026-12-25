// Starts the game server and the Vite dev server together. Open the Vite address; it finds the game server itself.
import { spawn } from 'node:child_process';
const kids = [spawn(process.execPath, ['--watch-path=server', '--watch-path=shared', 'server/server.js'], { stdio: 'inherit' }), spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit' })];
const stop = () => { for (const k of kids) k.kill(); process.exit(0); }; process.on('SIGINT', stop); process.on('SIGTERM', stop); for (const k of kids) k.on('exit', stop);
