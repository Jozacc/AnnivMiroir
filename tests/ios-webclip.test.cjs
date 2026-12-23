const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { makeWebClip } = require("../server/ios-webclip.cjs");
const icon = fs.readFileSync(path.join(__dirname, "../web/apple-touch-icon-manager-v3.png"));
test("profil iPhone contenant uniquement un raccourci et son icône", () => {
  const profile = makeWebClip("https://mirror.example:8443", icon);
  assert.ok(profile.includes("<string>com.apple.webClip.managed</string>"));
  assert.ok(profile.includes("<string>https://mirror.example:8443/</string>"));
  assert.ok(profile.includes("<data>" + icon.toString("base64") + "</data>"));
  assert.equal((profile.match(/<key>PayloadType<\/key>/g) || []).length, 2);
  assert.equal(profile, makeWebClip("https://mirror.example:8443", icon));
  assert.throws(() => makeWebClip("http://mirror.example", icon));
  assert.throws(() => makeWebClip("https://mirror.example", Buffer.from("invalid")));
});
