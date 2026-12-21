const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { dataDir } = require("./birthdays.cjs");

const settingsFile = path.join(dataDir, "mirror-settings.json");
const baseModules = Symbol.for("annivmiroir.baseModules");
const colorPattern = /^#[0-9a-f]{6}$/i;
const positions = ["top_bar","top_left","top_center","top_right","upper_third","middle_center","lower_third",
  "bottom_bar","bottom_left","bottom_center","bottom_right","fullscreen_above","fullscreen_below"];
function fingerprint(m) {
  const entries = m.config?.calendars || m.config?.feeds || [];
  return crypto.createHash("sha256").update(JSON.stringify([m.module, m.position, m.config?.type,
    entries.map(x => [x.name || x.title, x.url])])).digest("hex");
}
function overridesFor(collection, i, module) {
  const entry = collection[i];
  return entry?.fingerprint === fingerprint(module) ? entry : {};
}
function readSettings() {
  try {
    const data = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    if (data.version !== 1 || !data.calendars || !data.feeds) throw Error("Réglages illisibles.");
    return data;
  } catch (e) {
    if (e.code === "ENOENT") return { version: 1, calendars: {}, feeds: {}, layout: {} };
    throw e;
  }
}
function writeSettings(settings) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const tmp = settingsFile + "." + crypto.randomBytes(8).toString("hex") + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  fs.renameSync(tmp, settingsFile);
}
function apply(config) {
  if (!Array.isArray(config?.modules)) throw Error("Configuration des modules invalide.");
  const original = config.modules;
  Object.defineProperty(config, baseModules, { value: original, configurable: true });
  const settings = readSettings();
  config.modules = original.map((m, i) => {
    const layout = overridesFor(settings.layout || {}, i, m);
    const current = layout.fingerprint ? { ...m, disabled: !layout.enabled, position: layout.position } : m;
    if (m.module === "calendar" && Array.isArray(m.config?.calendars)) {
      const overrides = overridesFor(settings.calendars, i, m).items || {};
      const calendars = m.config.calendars.flatMap((c, j) => {
        const o = overrides[j] || {};
        return o.enabled === false ? [] : [{ ...c, ...(colorPattern.test(o.color || "") ? { color: o.color } : {}) }];
      });
      return { ...current, config: { ...m.config, calendars } };
    }
    if (m.module === "newsfeed" && Array.isArray(m.config?.feeds)) {
      const o = overridesFor(settings.feeds, i, m);
      return { ...current, config: { ...m.config, feeds: [
        ...m.config.feeds.filter((_, j) => o.hidden?.[j] !== true),
        ...(o.added || []).filter(f => f.enabled !== false).map(({ title, url }) => ({ title, url }))
      ] } };
    }
    return current;
  });
  return config;
}
function loadModules() {
  const file = path.join(os.homedir(), "MagicMirror/config/config.js");
  delete require.cache[require.resolve(file)];
  const config = require(file);
  if (!Array.isArray(config[baseModules])) throw Error("La gestion des modules n’est pas encore reliée à MagicMirror.");
  return config[baseModules];
}
function describe(modules, settings = readSettings()) {
  return modules.map((m, i) => {
    const layout = overridesFor(settings.layout || {}, i, m);
    const result = { id: i, module: m.module, position: layout.position || m.position || "",
      disabled: layout.fingerprint ? !layout.enabled : !!m.disabled,
      editableLayout: !!m.position && !["alert","updatenotification"].includes(m.module) };
    if (m.module === "calendar" && Array.isArray(m.config?.calendars)) {
      result.calendars = m.config.calendars.map((c, j) => {
        const o = overridesFor(settings.calendars, i, m).items?.[j] || {};
        return { id: j, name: c.name || "Agenda " + (j + 1), enabled: o.enabled !== false,
          color: colorPattern.test(o.color || c.color || "") ? (o.color || c.color) : "#ffffff" };
      });
    }
    if (m.module === "newsfeed" && Array.isArray(m.config?.feeds)) {
      const o = overridesFor(settings.feeds, i, m);
      result.feeds = [
        ...m.config.feeds.map((f, j) => ({ id: String(j), title: f.title || "Flux " + (j + 1),
          enabled: o.hidden?.[j] !== true, removable: false })),
        ...(o.added || []).map(f => ({ id: f.id, title: f.title, enabled: f.enabled !== false, removable: true }))
      ];
    }
    return result;
  });
}
function update(modules, action) {
  const s = readSettings(), i = action?.moduleId;
  if (!Number.isInteger(i) || !modules[i]) throw Error("Module introuvable.");
  const m = modules[i];
  if (action.type === "layout" && m.position && !["alert","updatenotification"].includes(m.module)) {
    if (typeof action.enabled !== "boolean" || !positions.includes(action.position)) throw Error("Affichage invalide.");
    s.layout ||= {};
    s.layout[i] = { fingerprint: fingerprint(m), enabled: action.enabled, position: action.position };
  } else if (action.type === "calendar" && m.module === "calendar") {
    const j = action.index;
    if (!Number.isInteger(j) || !m.config?.calendars?.[j] || typeof action.enabled !== "boolean" ||
        !colorPattern.test(action.color || "")) throw Error("Agenda invalide.");
    if (s.calendars[i]?.fingerprint !== fingerprint(m)) s.calendars[i] = { fingerprint: fingerprint(m), items: {} };
    s.calendars[i].items[j] = { enabled: action.enabled, color: action.color };
  } else if (m.module === "newsfeed" && ["feed-add", "feed-toggle", "feed-remove"].includes(action.type)) {
    if (s.feeds[i]?.fingerprint !== fingerprint(m)) s.feeds[i] = { fingerprint: fingerprint(m), hidden: {}, added: [] };
    const o = s.feeds[i];
    if (action.type === "feed-add") {
      const title = String(action.title || "").trim();
      let url;
      try { url = new URL(action.url); } catch { throw Error("Adresse RSS invalide."); }
      if (!title || title.length > 80 || !["http:", "https:"].includes(url.protocol) ||
          url.username || url.password || String(action.url).length > 2048) throw Error("Titre ou adresse RSS invalide.");
      if (o.added.length >= 30) throw Error("Limite de 30 flux ajoutés atteinte.");
      if (o.added.some(f => f.url === url.href) || m.config.feeds.some(f => f.url === url.href))
        throw Error("Ce flux existe déjà.");
      o.added.push({ id: crypto.randomUUID(), title, url: url.href, enabled: true });
    } else {
      const id = String(action.id), added = o.added.find(f => f.id === id);
      if (action.type === "feed-remove") {
        if (!added) throw Error("Seuls les flux ajoutés peuvent être supprimés.");
        o.added = o.added.filter(f => f.id !== id);
      } else {
        if (typeof action.enabled !== "boolean") throw Error("État invalide.");
        if (added) added.enabled = action.enabled;
        else if (/^\d+$/.test(id) && m.config.feeds[Number(id)]) o.hidden[id] = !action.enabled;
        else throw Error("Flux introuvable.");
      }
    }
  } else throw Error("Réglage indisponible pour ce module.");
  return s;
}
module.exports = { settingsFile, readSettings, writeSettings, apply, loadModules, describe, update };
