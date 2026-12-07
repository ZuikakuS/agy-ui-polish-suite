// Zero-Enable Ephemeral CDP bridge for agy-select-contrast.
// - Strictly never calls Page.enable, Runtime.enable, Page.addScriptToEvaluateOnNewDocument, or Runtime.addBinding.
// - Connects over raw loopback RFC-6455 WebSocket, runs a 1-shot Runtime.evaluate, and closes immediately.
// - Bypasses system HTTP_PROXY for loopback addresses.

import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_DEBUG_PORT } from '../../src/shared/schema.mjs';

for (const key of ['NO_PROXY', 'no_proxy']) {
  const cur = String(process.env[key] || '').trim();
  const needed = ['127.0.0.1', 'localhost', '::1', '[::1]'];
  const parts = cur ? cur.split(',').map((s) => s.trim()).filter(Boolean) : [];
  for (const h of needed) {
    if (!parts.includes(h)) parts.push(h);
  }
  process.env[key] = parts.join(',');
}

export function readDevToolsActivePort() {
  const roaming = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
  const candidates = [
    join(roaming, 'Antigravity', 'DevToolsActivePort'),
    join(homedir(), 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'),
    join(homedir(), '.config', 'Antigravity', 'DevToolsActivePort'),
  ];
  for (const file of candidates) {
    try {
      if (!existsSync(file)) continue;
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      const port = Number(lines[0]);
      if (Number.isInteger(port) && port > 0 && port <= 65535) {
        return { port, file };
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

function httpGetJson(host, port, pathname, timeoutMs = 1500) {
  return new Promise((resolvePromise, reject) => {
    const req = httpRequest({ host, port, path: pathname, method: 'GET', timeout: timeoutMs }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        try {
          resolvePromise(JSON.parse(text));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('CDP timeout')));
    req.on('error', reject);
    req.end();
  });
}

export async function probeCdpPort(port = DEFAULT_DEBUG_PORT, timeoutMs = 900) {
  for (const host of ['127.0.0.1', '::1']) {
    try {
      const v = await httpGetJson(host, port, '/json/version', timeoutMs);
      return { ok: true, host, port, browser: v.Browser || '' };
    } catch {
      /* try next */
    }
  }
  return { ok: false, host: '127.0.0.1', port };
}

export async function resolveActiveCdpEndpoint(preferredPort = DEFAULT_DEBUG_PORT) {
  const ports = [];
  const p = Number(preferredPort);
  if (Number.isInteger(p) && p >= 1024 && p <= 65535) ports.push(p);
  const active = readDevToolsActivePort();
  if (active && !ports.includes(active.port)) ports.push(active.port);
  if (!ports.includes(DEFAULT_DEBUG_PORT)) ports.push(DEFAULT_DEBUG_PORT);

  for (const port of ports) {
    const probed = await probeCdpPort(port);
    if (probed.ok) return probed;
  }
  return { ok: false, host: '127.0.0.1', port: ports[0] || DEFAULT_DEBUG_PORT, error: 'CDP port unreachable' };
}

export async function listCdpTargets(port, host = '127.0.0.1') {
  try {
    const list = await httpGetJson(host, port, '/json/list', 1800);
    return Array.isArray(list) ? list : [];
  } catch {
    const alt = host === '127.0.0.1' ? '::1' : '127.0.0.1';
    const list = await httpGetJson(alt, port, '/json/list', 1800);
    return Array.isArray(list) ? list : [];
  }
}

export function selectHubTargets(targets = []) {
  const pages = targets.filter((t) => t && t.type === 'page' && typeof t.webSocketDebuggerUrl === 'string');
  const scored = pages
    .map((t) => {
      const url = String(t.url || '');
      const title = String(t.title || '');
      if (/^(?:plugin|devtools|data|about):/i.test(url)) return { t, score: -200 };
      let score = 0;
      if (/^https:\/\/127\.0\.0\.1:\d+\//i.test(url)) score += 160;
      else if (/^http:\/\/127\.0\.0\.1:\d+\//i.test(url)) score += 40;
      if (/monaco-workbench|workbench\.html/i.test(url)) score += 120;
      if (/^vscode-file:\/\//i.test(url)) score += 40;
      if (/antigravity|反重力/i.test(title)) score += 50;
      if (/(?:curtain|splash|restarting|reconnecting|disconnected)/i.test(title)) score -= 100;
      return { t, score };
    })
    .sort((a, b) => b.score - a.score);

  const high = scored.filter((x) => x.score >= 100).map((x) => x.t);
  if (high.length > 0) return high;
  return scored[0] && scored[0].score > 0 ? [scored[0].t] : [];
}

function encodeWsTextFrame(text) {
  const payload = Buffer.from(String(text), 'utf8');
  const len = payload.length;
  const mask = randomBytes(4);
  let header;
  if (len < 126) {
    header = Buffer.alloc(6);
    header[0] = 0x81;
    header[1] = 0x80 | len;
    mask.copy(header, 2);
  } else if (len < 65536) {
    header = Buffer.alloc(8);
    header[0] = 0x81;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
    mask.copy(header, 4);
  } else {
    header = Buffer.alloc(14);
    header[0] = 0x81;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
    mask.copy(header, 10);
  }
  const masked = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i += 1) masked[i] = payload[i] ^ mask[i & 3];
  return Buffer.concat([header, masked]);
}

function encodeWsCloseFrame() {
  const mask = randomBytes(4);
  return Buffer.from([0x88, 0x80, mask[0], mask[1], mask[2], mask[3]]);
}

class EphemeralCdpSession {
  constructor(socket, initialHead = Buffer.alloc(0)) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.closed = false;
    this._rxBuf = initialHead.length > 0 ? Buffer.from(initialHead) : Buffer.alloc(0);
    this._fragChunks = [];

    socket.on('data', (chunk) => {
      this._rxBuf = this._rxBuf.length === 0 ? chunk : Buffer.concat([this._rxBuf, chunk]);
      this._drainFrames();
    });

    const onDone = () => {
      if (this.closed) return;
      this.closed = true;
      for (const { reject } of this.pending.values()) reject(new Error('CDP socket closed'));
      this.pending.clear();
    };
    socket.on('close', onDone);
    socket.on('end', onDone);
    socket.on('error', () => {});
  }

  _drainFrames() {
    while (this._rxBuf.length >= 2) {
      const b0 = this._rxBuf[0];
      const b1 = this._rxBuf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const isMasked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this._rxBuf.length < 4) return;
        payloadLen = this._rxBuf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._rxBuf.length < 10) return;
        payloadLen = Number(this._rxBuf.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = isMasked ? 4 : 0;
      if (this._rxBuf.length < offset + maskLen + payloadLen) return;

      let body = this._rxBuf.subarray(offset + maskLen, offset + maskLen + payloadLen);
      if (isMasked) {
        const mask = this._rxBuf.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i += 1) unmasked[i] = body[i] ^ mask[i & 3];
        body = unmasked;
      }
      this._rxBuf = this._rxBuf.subarray(offset + maskLen + payloadLen);

      if (opcode === 0x08) {
        this.close();
        return;
      }
      if (opcode === 0x09) {
        const pongMask = randomBytes(4);
        const len = Math.min(125, body.length);
        const pong = Buffer.alloc(6 + len);
        pong[0] = 0x8a;
        pong[1] = 0x80 | len;
        pongMask.copy(pong, 2);
        for (let i = 0; i < len; i += 1) pong[6 + i] = body[i] ^ pongMask[i & 3];
        try { this.socket.write(pong); } catch { /* ignore */ }
        continue;
      }
      if (opcode === 0x0a) continue;
      if (opcode === 0x01 || opcode === 0x00) {
        this._fragChunks.push(Buffer.from(body));
        if (!fin) continue;
        const text = Buffer.concat(this._fragChunks).toString('utf8');
        this._fragChunks = [];
        try {
          const msg = JSON.parse(text);
          if (msg.id != null && this.pending.has(msg.id)) {
            const entry = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) entry.reject(new Error(msg.error.message || 'CDP error'));
            else entry.resolve(msg.result);
          }
        } catch {
          /* ignore */
        }
      }
    }
  }

  send(method, params = {}, timeoutMs = 4000) {
    if (this.closed) return Promise.reject(new Error('CDP session closed'));
    const id = this.nextId++;
    return new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`CDP timeout: ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolvePromise(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      try {
        this.socket.write(encodeWsTextFrame(JSON.stringify({ id, method, params })));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try { this.socket.write(encodeWsCloseFrame()); } catch { /* ignore */ }
    try { this.socket.end(); } catch { /* ignore */ }
    try { this.socket.destroy(); } catch { /* ignore */ }
  }

  static connect(wsUrl, timeoutMs = 3000) {
    const u = new URL(wsUrl);
    const port = Number(u.port || 80);
    const host = u.hostname || '127.0.0.1';
    const pathAndQuery = `${u.pathname || '/'}${u.search || ''}`;
    const wsKey = randomBytes(16).toString('base64');

    return new Promise((resolvePromise, reject) => {
      let settled = false;
      const req = httpRequest({
        host,
        port,
        path: pathAndQuery,
        method: 'GET',
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': wsKey,
        },
        timeout: timeoutMs,
      });

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { req.destroy(); } catch { /* ignore */ }
        reject(new Error(`CDP WebSocket timeout: ${wsUrl}`));
      }, timeoutMs);

      req.on('upgrade', (_res, socket, head) => {
        if (settled) {
          try { socket.destroy(); } catch { /* ignore */ }
          return;
        }
        settled = true;
        clearTimeout(timer);
        socket.setNoDelay?.(true);
        resolvePromise(new EphemeralCdpSession(socket, head));
      });

      req.on('response', (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        res.resume();
        reject(new Error(`CDP upgrade rejected (${res.statusCode})`));
      });

      req.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });

      req.end();
    });
  }
}

export async function evaluateTargetEphemeral(wsUrl, expression, timeoutMs = 4000) {
  const session = await EphemeralCdpSession.connect(wsUrl, Math.min(3000, timeoutMs));
  try {
    const res = await session.send(
      'Runtime.evaluate',
      {
        expression,
        returnByValue: true,
        awaitPromise: false,
      },
      timeoutMs,
    );
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Host evaluation exception');
    }
    return res?.result?.value;
  } finally {
    session.close();
  }
}
