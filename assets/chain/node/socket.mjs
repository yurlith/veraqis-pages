// VERAQIS test chain — a small WebSocket server (RFC 6455), so that nothing has to be installed. Text messages only.
import crypto from 'node:crypto';

const frame = (op, data) => { const n = data.length, h = n < 126 ? Buffer.from([128 | op, n]) : n < 65536 ? Buffer.from([128 | op, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([128 | op, 127, 0, 0, 0, 0]), Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])]); return Buffer.concat([h, data]); };
/** `welcome(request)` decides who may connect; `open(send)` gives { text(message), close() } for one connection. */
export function serve(server, { welcome, open, max }) {
  let count = 0; server.on('upgrade', (req, sock) => {
    const key = req.headers['sec-websocket-key'], no = (code, why) => { sock.end(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\n\r\n`); }; sock.on('error', () => sock.destroy());
    if (!welcome(req)) return no(403, 'Forbidden'); if (count >= 50) return no(503, 'Busy'); if ((req.headers.upgrade || '').toLowerCase() !== 'websocket' || req.headers['sec-websocket-version'] !== '13' || !/^[A-Za-z0-9+/]{22}==$/.test(key || '')) return no(400, 'Bad Request');
    count++; sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
    const user = open((t) => { if (sock.writable && sock.writableLength < 32e6) sock.write(frame(1, Buffer.from(t))); else sock.destroy(); }); let box = Buffer.alloc(0), parts = [], size = 0, queue = Promise.resolve();
    const stop = (code) => { if (sock.writable) sock.end(frame(8, Buffer.from([code >> 8, code & 255]))); };
    sock.on('close', () => { count--; user.close(); });
    sock.on('data', (d) => {
      box = Buffer.concat([box, d]); for (;;) {
        if (box.length < 2) return; const fin = box[0] & 128, op = box[0] & 15; let n = box[1] & 127, at = 2; if (box[0] & 112 || !(box[1] & 128)) return stop(1002);      // a browser and every tool mask what they send
        if (n === 126) { if (box.length < 4) return; n = box.readUInt16BE(2); at = 4; } else if (n === 127) { if (box.length < 10) return; if (box.readUInt32BE(2)) return stop(1009); n = box.readUInt32BE(6); at = 10; } if (size + n > max) return stop(1009); if (op > 7 && (n > 125 || !fin)) return stop(1002);
        if (box.length < at + 4 + n) return; const mask = box.subarray(at, at + 4), data = Buffer.from(box.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) data[i] ^= mask[i & 3]; box = box.subarray(at + 4 + n);
        if (op === 8) return stop(1000); if (op === 9) { sock.write(frame(10, data)); continue; } if (op === 10) continue; if (op === 2) return stop(1003); if ((op === 0) !== parts.length > 0 || op > 2) return stop(1002);
        parts.push(data); size += n; if (fin) { const t = Buffer.concat(parts).toString('utf8'); parts = []; size = 0; queue = queue.then(() => user.text(t)).catch(() => stop(1011)); }
      }
    });
  });
}
