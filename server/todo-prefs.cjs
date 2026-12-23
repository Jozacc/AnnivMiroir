const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { dataDir } = require("./birthdays.cjs");
const file = path.join(dataDir, "todo-prefs.json");
function read() {
  try { return { listId: "", limit: 6, showDueDate: true, ...JSON.parse(fs.readFileSync(file, "utf8")) }; }
  catch (e) { if (e.code === "ENOENT") return { listId: "", limit: 6, showDueDate: true }; throw e; }
}
function write(p) {
  if (typeof p.listId !== "string" || p.listId.length > 500 || !Number.isInteger(p.limit) ||
      p.limit < 1 || p.limit > 30 || typeof p.showDueDate !== "boolean") throw Error("Réglages invalides.");
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const tmp = file + "." + crypto.randomBytes(8).toString("hex");
  fs.writeFileSync(tmp, JSON.stringify({ listId: p.listId, limit: p.limit, showDueDate: p.showDueDate }), { mode: 0o600, flag: "wx" });
  fs.renameSync(tmp, file);
}
module.exports = { read, write };
