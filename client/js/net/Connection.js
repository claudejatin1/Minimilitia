// One interface for both transports: a WebSocket to the game server, or the offline worker.
import { PROTOCOL } from '@shared/net/protocol.js';

/** The public server used by static copies of the page, which cannot host matches themselves. */
const PUBLIC_SERVER = 'wss://battleultimate.onrender.com/ws';
export function serverUrl() {
  const q = new URLSearchParams(location.search).get('server') || localStorage.getItem('bu.server') || window.BU_SERVER || import.meta.env.VITE_SERVER_URL || ''; if (q) return q.replace(/^http/, 'ws').replace(/\/+$/, '').replace(/\/ws$/, '') + '/ws';
  if (import.meta.env.DEV) return `ws://${location.hostname}:3000/ws`; if (location.hostname.endsWith('github.io') || location.protocol === 'file:') return PUBLIC_SERVER; return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
}
export class Connection {
  /** handlers: { event(obj), snap(buffer), state('open'|'lost'|'closed') } */
  constructor(h, hello) { this.h = h; this.hello = hello; this.ping = 0; this.offset = null; this.offline = false; this.up = false; this.jit = 0; }
  openWorker() { this.offline = true; const w = (this.w = new Worker(new URL('./offline.worker.js', import.meta.url), { type: 'module' })); w.onmessage = (e) => { if (typeof e.data === 'string') { if (e.data === '{"t":"open"}') { this.up = true; this.greet(); this.h.state('open'); } else this.h.event(JSON.parse(e.data)); } else this.h.snap(e.data); }; w.onerror = (e) => { console.error('offline server', e.message); this.h.state('closed', 'The offline match could not start on this browser.'); }; this.timer = setInterval(() => this.sendPing(), 1500); }
  openSocket(url = serverUrl()) {
    this.offline = false; this.url = url; this.closed = false; const ws = (this.ws = new WebSocket(url)); ws.binaryType = 'arraybuffer'; const t = setTimeout(() => { if (!this.up) ws.close(); }, 45000); // a sleeping free server needs most of a minute to wake
   
    ws.onopen = () => { clearTimeout(t); this.up = true; this.tries = 0; this.greet(this.was); this.was = true; this.h.state('open'); clearInterval(this.timer); this.timer = setInterval(() => this.sendPing(), 1500); this.sendPing(); }; ws.onmessage = (e) => (typeof e.data === 'string' ? this.h.event(JSON.parse(e.data)) : this.h.snap(e.data));
    ws.onclose = () => { clearTimeout(t); clearInterval(this.timer); const had = this.up; this.up = false; if (this.closed) return; this.tries = (this.tries || 0) + 1; if ((had || this.was) && this.tries < 9) { this.h.state('lost'); setTimeout(() => { if (!this.closed) this.openSocket(url); }, Math.min(4000, 400 * this.tries)); } else this.h.state('closed', this.was ? 'Connection lost.' : 'The game server cannot be reached.'); };
  }
  greet(resume) { this.send({ t: 'hello', v: PROTOCOL, resume: resume ? 1 : 0, ...this.hello() }); }
  sendPing() { this.send({ t: 'ping', c: Math.round(performance.now()), p: Math.round(this.ping) }); }
  pong(o) { const now = performance.now(), rtt = now - o.c; this.ping = this.ping ? this.ping * 0.7 + rtt * 0.3 : rtt; void o.s; }
  send(o) { const d = o instanceof ArrayBuffer ? o : JSON.stringify(o); if (this.w) this.w.postMessage(d); else if (this.ws?.readyState === 1) this.ws.send(d); }
  pause(p) { this.w?.postMessage({ pause: p }); }
  close() { this.closed = true; clearInterval(this.timer); this.w?.terminate(); this.w = null; this.ws?.close(); this.up = false; }
}
