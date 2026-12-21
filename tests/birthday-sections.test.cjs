const test = require("node:test");
const assert = require("node:assert/strict");
const { birthdaySections } = require("../server/birthdays.cjs");

test("aujourd’hui, demain et mois courant sans doublons", () => {
  const people = [
    { name: "A", date: "1990-12-22" },
    { name: "B", date: "2000-12-23" },
    { name: "C", date: "1980-12-01" },
    { name: "D", date: "1995-12-30" },
    { name: "E", date: "1990-11-22" }
  ];
  const sections = birthdaySections(people, new Date("2026-12-21T23:30:00Z"));
  assert.deepEqual(sections.today.map(p => [p.name, p.age]), [["A", 36]]);
  assert.deepEqual(sections.tomorrow.map(p => [p.name, p.age]), [["B", 26]]);
  assert.deepEqual(sections.month.map(p => [p.name, p.past]), [["C", true], ["D", false]]);
});

test("demain peut être dans la nouvelle année", () => {
  const sections = birthdaySections([{ name: "A", date: "2000-01-01" }], new Date("2026-12-31T12:00:00Z"));
  assert.deepEqual(sections.tomorrow, [{ name: "A", age: 27, date: "2027-01-01", past: false }]);
  assert.equal(sections.month.length, 0);
});

test("le 29 février est affiché le 28 les années non bissextiles", () => {
  const people = [{ name: "A", date: "2000-02-29" }];
  assert.equal(birthdaySections(people, new Date("2025-02-27T12:00:00Z")).tomorrow[0].age, 25);
  assert.equal(birthdaySections(people, new Date("2024-02-28T12:00:00Z")).tomorrow[0].date, "2024-02-29");
});
