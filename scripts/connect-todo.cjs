const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const home = os.homedir();
const file = path.join(home, "MagicMirror/config/config.js");
const backups = path.join(home, ".local/share/mirror-birthdays/backups");
const marker = "// AnnivMiroir module settings";
const source = fs.readFileSync(file, "utf8");
const config = require(file);
if (config.modules.some(m => m.module === "MMM-MicrosoftToDo")) {
  console.log("Module déjà configuré."); process.exit(0);
}
if (!source.includes(marker)) throw Error("Liaison Miroir Manager introuvable.");
fs.mkdirSync(backups, { recursive: true, mode: 0o700 });
fs.writeFileSync(path.join(backups, "config-before-todo-" + Date.now() + ".js"), source, { mode: 0o600, flag: "wx" });
const addition = 'config.modules.push({ module: "MMM-MicrosoftToDo", position: "bottom_right", disabled: true, header: "Microsoft To Do" });\n';
try {
  fs.writeFileSync(file, source.replace(marker, addition + marker));
  delete require.cache[require.resolve(file)];
  const updated = require(file);
  if (!updated[Symbol.for("annivmiroir.baseModules")]?.some(m => m.module === "MMM-MicrosoftToDo"))
    throw Error("Configuration invalide.");
} catch (e) { fs.writeFileSync(file, source); throw e; }
console.log("Module ajouté, en attente de connexion Microsoft.");
