const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mirror-settings-test-"));
process.env.BIRTHDAY_DATA_DIR = dir;
const settings = require("../server/mirror-settings.cjs");
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const modules = [
  { module: "calendar", config: { calendars: [
    { name: "A", url: "https://example.test/private", color: "#123456" },
    { name: "B", url: "https://example.test/other", color: "#abcdef" }
  ] } },
  { module: "newsfeed", config: { feeds: [{ title: "Journal", url: "https://example.test/feed" }] } },
  { module: "clock" }
];
test("les agendas gardent leur identité et leurs URL privées", () => {
  const next = settings.update(modules, { type: "calendar", moduleId: 0, index: 0, enabled: false, color: "#112233" });
  settings.writeSettings(next);
  const config = settings.apply({ modules });
  assert.equal(config.modules[0].config.calendars.length, 1);
  assert.equal(config[Symbol.for("annivmiroir.baseModules")].length, 3);
  const summary = settings.describe(modules);
  assert.equal(summary[0].calendars[0].enabled, false);
  assert.ok(!JSON.stringify(summary).includes("example.test"));
});
test("ajout, masquage et suppression d’un flux", () => {
  settings.writeSettings(settings.update(modules, { type: "feed-add", moduleId: 1, title: "Radio", url: "https://example.test/radio" }));
  const added = settings.describe(modules)[1].feeds[1];
  assert.equal(added.title, "Radio");
  settings.writeSettings(settings.update(modules, { type: "feed-toggle", moduleId: 1, id: added.id, enabled: false }));
  assert.equal(settings.apply({ modules }).modules[1].config.feeds.length, 1);
  settings.writeSettings(settings.update(modules, { type: "feed-remove", moduleId: 1, id: added.id }));
  assert.equal(settings.describe(modules)[1].feeds.length, 1);
  assert.throws(() => settings.update(modules, { type: "feed-add", moduleId: 1, title: "X", url: "file:///etc/passwd" }));
  assert.throws(() => settings.update(modules, { type: "calendar", moduleId: 0, index: 0, enabled: true, color: "red" }));
});
test("position et visibilité d’un module", () => {
  const list = [{ module: "clock", position: "top_left" }];
  settings.writeSettings(settings.update(list, { type: "layout", moduleId: 0, enabled: false, position: "top_right" }));
  const applied = settings.apply({ modules: list }).modules[0];
  assert.equal(applied.disabled, true);
  assert.equal(applied.position, "top_right");
  assert.throws(() => settings.update(list, { type: "layout", moduleId: 0, enabled: true, position: "invalid" }));
});
