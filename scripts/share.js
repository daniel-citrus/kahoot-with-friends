// Puts the game on the internet so phones on mobile data can join. Run with: npm run share
// Opens a Cloudflare quick tunnel (free, no account), then starts the server with the QR code
// pointing at the tunnel's address. The address is new every time.
import { spawn } from 'node:child_process';

const PORT = Number(process.env.PORT) || 3000;
const WAIT_MS = 30_000;

console.log('\n  Opening a tunnel with cloudflared…');
const tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], {
  stdio: ['ignore', 'ignore', 'pipe'],
});

// cloudflared logs to stderr; the tunnel's address shows up there a few seconds in.
let log = '';
const publicUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`No tunnel address after ${WAIT_MS / 1000} seconds.`)), WAIT_MS);
  tunnel.stderr.on('data', (chunk) => {
    log += chunk;
    const found = log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (found) {
      clearTimeout(timer);
      resolve(found[0]);
    }
  });
  tunnel.on('error', (err) => {
    clearTimeout(timer);
    reject(err.code === 'ENOENT' ? new Error('cloudflared is not installed. Install it with: brew install cloudflared') : err);
  });
  tunnel.on('exit', (code) => {
    clearTimeout(timer);
    reject(new Error(`cloudflared stopped (exit code ${code}).`));
  });
}).catch((err) => {
  console.error(`\n  ${err.message}\n`);
  if (/status 429/.test(log)) console.error('  Cloudflare is turning away new quick tunnels right now. Try again in a few minutes.\n');
  else if (log) console.error(log);
  tunnel.kill();
  process.exit(1);
});

const server = spawn(process.execPath, ['server.js'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: String(PORT), PUBLIC_URL: publicUrl },
});

// Whichever stops first takes the other down with it.
const stop = (code) => {
  tunnel.kill();
  server.kill();
  process.exit(code ?? 0);
};
tunnel.removeAllListeners('exit');
tunnel.on('exit', () => {
  console.error('\n  The tunnel closed, so phones can no longer reach the game. Stopping.\n');
  stop(1);
});
server.on('exit', stop);
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
