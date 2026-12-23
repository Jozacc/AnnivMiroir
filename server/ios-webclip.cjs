const crypto = require("node:crypto");
function escapeXml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function uuid(seed) {
  const h = crypto.createHash("sha256").update(seed).digest().subarray(0, 16);
  h[6] = (h[6] & 15) | 64;
  h[8] = (h[8] & 63) | 128;
  const s = h.toString("hex").toUpperCase();
  return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join("-");
}
function makeWebClip(origin, png) {
  const url = new URL("/", origin);
  if (url.protocol !== "https:" || url.username || url.password) throw Error("Adresse HTTPS requise.");
  if (!Buffer.isBuffer(png) || png.length > 1000000 || !png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))
    throw Error("Icône PNG invalide.");
  const address = url.href;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>PayloadType</key><string>Configuration</string>
<key>PayloadVersion</key><integer>1</integer>
<key>PayloadIdentifier</key><string>local.miroir-manager.webclip</string>
<key>PayloadUUID</key><string>${uuid(address + ":profile")}</string>
<key>PayloadDisplayName</key><string>Miroir Manager</string>
<key>PayloadDescription</key><string>Ajoute uniquement le raccourci Miroir Manager à l’écran d’accueil.</string>
<key>PayloadRemovalDisallowed</key><false/>
<key>PayloadContent</key><array><dict>
<key>PayloadType</key><string>com.apple.webClip.managed</string>
<key>PayloadVersion</key><integer>1</integer>
<key>PayloadIdentifier</key><string>local.miroir-manager.webclip.home</string>
<key>PayloadUUID</key><string>${uuid(address + ":clip")}</string>
<key>PayloadDisplayName</key><string>Miroir Manager</string>
<key>Label</key><string>Miroir Manager</string>
<key>URL</key><string>${escapeXml(address)}</string>
<key>FullScreen</key><true/>
<key>IsRemovable</key><true/>
<key>Precomposed</key><true/>
<key>Icon</key><data>${png.toString("base64")}</data>
</dict></array></dict></plist>`;
}
module.exports = { makeWebClip };
