const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mirror-todo-test-"));
process.env.BIRTHDAY_DATA_DIR = dir;
const auth = require("../server/todo-auth.cjs");
const prefs = require("../server/todo-prefs.cjs");
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
test("connexion personnelle et stockage privé sans exposer de jetons", async () => {
  const fetchOriginal = global.fetch, now = Date.now;
  let time = now();
  Date.now = () => time;
  global.fetch = async (url, options) => {
    assert.ok(url.startsWith("https://login.microsoftonline.com/consumers/"));
    if (url.endsWith("devicecode")) return { ok: true, json: async () => ({
      device_code: "device", user_code: "ABCD", verification_uri: "https://microsoft.com/devicelogin",
      interval: 5, expires_in: 600 }) };
    assert.equal(options.body.get("grant_type"), "urn:ietf:params:oauth:grant-type:device_code");
    return { ok: true, json: async () => ({ access_token: "test-access", refresh_token: "test-refresh", expires_in: 3600 }) };
  };
  try {
    await assert.rejects(auth.start("invalid", "session"));
    const challenge = await auth.start("12345678-1234-1234-1234-123456789abc", "session");
    assert.equal(challenge.code, "ABCD");
    assert.equal((await auth.poll("session")).state, "pending");
    time += 6000;
    assert.equal((await auth.poll("session")).state, "connected");
    assert.equal(await auth.accessToken(), "test-access");
    assert.ok(auth.connected());
    prefs.write({ listId: "", limit: 5, showDueDate: true });
    assert.equal(prefs.read().limit, 5);
    assert.throws(() => prefs.write({ listId: "", limit: 999, showDueDate: true }));
  } finally { global.fetch = fetchOriginal; Date.now = now; }
});
