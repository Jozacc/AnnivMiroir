const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const home = os.homedir();
const file = path.join(home, "MagicMirror/config/config.js");
const dir = path.join(home, ".local/share/mirror-birthdays/backups");
const marker = "// AnnivMiroir module settings";
const source = fs.readFileSync(file, "utf8");
if (source.includes(marker)) {
  require(file);
  console.log("Liaison déjà présente.");
  process.exit(0);
}
const original = require(file);
if (!Array.isArray(original.modules)) throw Error("Configuration invalide.");
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const backup = path.join(dir, "config-before-module-manager-" + Date.now() + ".js");
fs.writeFileSync(backup, source, { mode: 0o600, flag: "wx" });
const hook = '\n' + marker + '\nif (typeof module !== "undefined" && module.exports) {\n' +
  '  require(require("node:path").join(require("node:os").homedir(), "mirror-birthdays/mirror-settings.cjs")).apply(module.exports);\n}\n';
try {
  fs.writeFileSync(file, source + hook);
  delete require.cache[require.resolve(file)];
  const config = require(file);
  if (!Array.isArray(config[Symbol.for("annivmiroir.baseModules")])) throw Error("Liaison invalide.");
} catch (e) {
  fs.writeFileSync(file, source);
  throw e;
}
console.log("Liaison créée et configuration sauvegardée.");
