(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.AnnivCore = api;
})(globalThis, function () {
  "use strict";
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"
  });
  function today(now = new Date()) {
    const p = Object.fromEntries(formatter.formatToParts(now).map(x => [x.type, x.value]));
    return { year: +p.year, month: +p.month, day: +p.day };
  }
  function leap(y) { return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0); }
  function parseDate(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const [year, month, day] = s.split("-").map(Number);
    const d = new Date(Date.UTC(year, month - 1, day));
    if (year < 1900 || d.getUTCFullYear() !== year || d.getUTCMonth() + 1 !== month || d.getUTCDate() !== day) return null;
    return { year, month, day };
  }
  function iso(p) { return String(p.year).padStart(4, "0") + "-" + String(p.month).padStart(2, "0") + "-" + String(p.day).padStart(2, "0"); }
  function validate(p, now = new Date()) {
    if (!p || typeof p.name !== "string") throw Error("Le nom est obligatoire.");
    const name = p.name.trim().replace(/\s+/g, " ");
    const d = parseDate(p.date), t = today(now);
    if (!name || name.length > 80 || /[\u0000-\u001f]/.test(name)) throw Error("Nom invalide (80 caractères maximum).");
    if (!d || d.year > t.year || t.year - d.year > 130 || iso(d) > iso(t)) throw Error("Date de naissance invalide.");
    return { name, date: p.date };
  }
  function nextBirthday(p, now = new Date()) {
    const b = parseDate(p.date), t = today(now);
    if (!b) return null;
    const current = Date.UTC(t.year, t.month - 1, t.day);
    let year = t.year;
    const occurrence = y => Date.UTC(y, b.month - 1, b.month === 2 && b.day === 29 && !leap(y) ? 28 : b.day);
    let at = occurrence(year);
    if (at < current) at = occurrence(++year);
    return { at, days: Math.round((at - current) / 86400000), age: year - b.year };
  }
  function key(p) { return p.name.trim().toLocaleLowerCase("fr") + "\n" + p.date; }
  function importPeople(value, now = new Date()) {
    const list = Array.isArray(value) ? value : value && value.format === "anniv-miroir" && value.version === 1 ? value.people : null;
    if (!Array.isArray(list) || list.length > 1000) throw Error("Fichier invalide ou trop volumineux.");
    return list.map(p => validate(p, now));
  }
  function merge(existing, incoming, makeId) {
    const result = existing.slice(), keys = new Set(result.map(key));
    let added = 0;
    for (const p of incoming) {
      if (keys.has(key(p))) continue;
      if (result.length >= 1000) throw Error("La liste dépasse 1 000 personnes.");
      result.push({ id: makeId(), name: p.name, date: p.date });
      keys.add(key(p)); added++;
    }
    return { people: result, added };
  }
  return { today, leap, parseDate, iso, validate, nextBirthday, key, importPeople, merge };
});
