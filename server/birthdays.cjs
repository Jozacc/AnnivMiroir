const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");

const dataDir = process.env.BIRTHDAY_DATA_DIR || path.join(os.homedir(), ".local/share/mirror-birthdays");
const dataFile = path.join(dataDir, "birthdays.json");
const zone = "Europe/Paris";
const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
function today(now = new Date()) {
  const p = Object.fromEntries(formatter.formatToParts(now).map(x => [x.type, x.value]));
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day) };
}
function leap(y) { return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0); }
function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || d.getUTCFullYear() !== year || d.getUTCMonth() + 1 !== month || d.getUTCDate() !== day) return null;
  return { year, month, day };
}
function validatePerson(input, now = new Date()) {
  if (!input || typeof input.name !== "string" || typeof input.date !== "string") throw Error("Nom et date requis.");
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 80 || /[\u0000-\u001f]/.test(name)) throw Error("Nom invalide (80 caractères maximum).");
  const d = parseDate(input.date), t = today(now);
  if (!d || d.year > t.year || t.year - d.year > 130 ||
      Date.UTC(d.year,d.month-1,d.day) > Date.UTC(t.year,t.month-1,t.day)) throw Error("Date de naissance invalide.");
  return { name, date: input.date };
}
function birthdayToday(person, now = new Date()) {
  const b = parseDate(person.date), t = today(now);
  if (!b) return null;
  const day = b.month === 2 && b.day === 29 && !leap(t.year) ? 28 : b.day;
  return b.month === t.month && day === t.day && b.year <= t.year
    ? { name: person.name, age: t.year - b.year } : null;
}
function birthdaySections(people, now = new Date()) {
  const t = today(now);
  const current = Date.UTC(t.year, t.month - 1, t.day);
  const next = new Date(current + 86400000);
  const sections = { today: [], tomorrow: [], month: [] };
  for (const person of people) {
    const b = parseDate(person.date);
    if (!b || b.year > t.year) continue;
    const occurrence = year => Date.UTC(year, b.month - 1,
      b.month === 2 && b.day === 29 && !leap(year) ? 28 : b.day);
    const thisYear = occurrence(t.year), nextYear = occurrence(next.getUTCFullYear());
    const item = (at, year) => ({
      name: person.name, age: year - b.year,
      date: new Date(at).toISOString().slice(0, 10), past: at < current
    });
    if (thisYear === current) sections.today.push(item(thisYear, t.year));
    else if (nextYear === next.getTime()) sections.tomorrow.push(item(nextYear, next.getUTCFullYear()));
    else if (b.month === t.month) sections.month.push(item(thisYear, t.year));
  }
  for (const list of Object.values(sections))
    list.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, "fr"));
  return sections;
}
function readPeople() {
  try {
    const list = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    if (!Array.isArray(list)) throw Error("Liste invalide.");
    return list;
  } catch (e) { if (e.code === "ENOENT") return []; throw e; }
}
function writePeople(list) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const tmp = dataFile + "." + crypto.randomBytes(8).toString("hex") + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  if (fs.existsSync(dataFile)) fs.copyFileSync(dataFile, dataFile + ".bak");
  fs.renameSync(tmp, dataFile);
  fs.chmodSync(dataFile, 0o600);
}
module.exports = { dataDir, dataFile, today, leap, parseDate, validatePerson, birthdayToday, birthdaySections, readPeople, writePeople };
