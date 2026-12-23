const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const dir = path.join(__dirname, "..", "web");
const table = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function chunk(type, data) {
  const t = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4);
  let c = 0xffffffff;
  for (const b of Buffer.concat([t, data])) c = table[(c ^ b) & 255] ^ (c >>> 8);
  size.writeUInt32BE(data.length); crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
  return Buffer.concat([size, t, data, crc]);
}
function rounded(x, y, l, t, w, h, r) {
  const dx = Math.max(l + r - x, 0, x - (l + w - r));
  const dy = Math.max(t + r - y, 0, y - (t + h - r));
  return x >= l && x <= l + w && y >= t && y <= t + h && dx * dx + dy * dy <= r * r;
}
function star(x, y, cx, cy, w, h) {
  return Math.sqrt(Math.abs(x - cx) / w) + Math.sqrt(Math.abs(y - cy) / h) < 1;
}
function pixel(x, y) {
  const glow = Math.max(0, 1 - Math.hypot(x - 64, y - 45) / 210);
  let c = [17 + 10 * glow, 43 + 22 * glow, 40 + 19 * glow];
  if (rounded(x, y, 46, 22, 100, 144, 46)) {
    const t = Math.max(0, Math.min(1, (x + y) / 310));
    c = [250 - 49 * t, 218 - 54 * t, 153 - 57 * t];
  }
  if (rounded(x, y, 52, 28, 88, 132, 40)) {
    const t = Math.max(0, Math.min(1, (x + y) / 310));
    c = [88 - 52 * t, 167 - 66 * t, 145 - 55 * t];
    if (x + y > 115 && x + y < 130) c = c.map(v => v + 22);
    if (x + y > 137 && x + y < 141) c = c.map(v => v + 15);
  }
  if (star(x, y, 145, 43, 13, 18) || star(x, y, 76, 115, 8, 11)) c = [255, 228, 166];
  return c;
}
function make(n) {
  const rows = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const sum = [0, 0, 0];
    for (const dy of [.25, .75]) for (const dx of [.25, .75]) {
      const c = pixel((x + dx) * 192 / n, (y + dy) * 192 / n);
      for (let k = 0; k < 3; k++) sum[k] += c[k];
    }
    const offset = y * (n * 3 + 1) + 1 + x * 3;
    for (let k = 0; k < 3; k++) rows[offset + k] = Math.round(sum[k] / 4);
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk("IHDR", h), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
for (const [n, files] of [[180, ["apple-touch-icon.png","apple-touch-icon-manager-v3.png"]],
  [192, ["icon-192.png","manager-192.png"]], [512, ["icon-512.png","manager-512.png"]]]) {
  const png = make(n);
  for (const file of files) fs.writeFileSync(path.join(dir, file), png);
}
