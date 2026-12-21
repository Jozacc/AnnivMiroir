const test=require("node:test");
const assert=require("node:assert/strict");
const b=require("../server/birthdays.cjs");
test("anniversaire et âge en heure de Paris",()=>{
  assert.deepEqual(b.birthdayToday({name:"Camille",date:"1990-12-22"},new Date("2026-12-21T23:30:00Z")),{name:"Camille",age:36});
  assert.equal(b.birthdayToday({name:"Camille",date:"1990-12-22"},new Date("2026-12-21T12:00:00Z")),null);
});
test("29 février les années non bissextiles",()=>{
  const p={name:"Alex",date:"2000-02-29"};
  assert.equal(b.birthdayToday(p,new Date("2024-02-29T12:00:00Z")).age,24);
  assert.equal(b.birthdayToday(p,new Date("2025-02-28T12:00:00Z")).age,25);
  assert.equal(b.birthdayToday(p,new Date("2025-03-01T12:00:00Z")),null);
});
test("validation des dates",()=>{
  assert.throws(()=>b.validatePerson({name:"X",date:"2001-02-29"}));
  assert.throws(()=>b.validatePerson({name:"X",date:"2099-01-01"}));
  assert.throws(()=>b.validatePerson({name:" ",date:"1990-01-01"}));
  assert.deepEqual(b.validatePerson({name:"  Ana  ",date:"1990-01-01"}),{name:"Ana",date:"1990-01-01"});
});
