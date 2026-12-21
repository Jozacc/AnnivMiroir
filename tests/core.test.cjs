const test=require("node:test"), assert=require("node:assert/strict");
const c=require("../web/core.js");
const now=new Date("2026-12-21T23:30:00Z");
test("date et âge à Paris",()=>{
  assert.deepEqual(c.today(now),{year:2026,month:12,day:22});
  const n=c.nextBirthday({name:"Camille",date:"1990-12-22"},now);
  assert.equal(n.days,0); assert.equal(n.age,36);
  assert.equal(c.nextBirthday({date:"1990-12-21"},now).age,37);
});
test("29 février et changement d’année",()=>{
  assert.equal(c.nextBirthday({date:"2000-02-29"},new Date("2025-02-28T12:00Z")).days,0);
  assert.equal(c.nextBirthday({date:"2000-02-29"},new Date("2024-02-28T12:00Z")).days,1);
  assert.equal(c.nextBirthday({date:"2000-01-01"},new Date("2026-12-31T12:00Z")).age,27);
});
test("validation et import sans doublon",()=>{
  assert.throws(()=>c.validate({name:"X",date:"2001-02-29"},now));
  assert.throws(()=>c.validate({name:"X",date:"2030-01-01"},now));
  const p=c.validate({name:"  Ana  ",date:"1990-01-01"},now);
  const incoming=c.importPeople({format:"anniv-miroir",version:1,people:[p,p]},now);
  const result=c.merge([{id:"1",...p}],incoming,()=>"2");
  assert.equal(result.added,0); assert.equal(result.people.length,1);
  assert.throws(()=>c.importPeople({version:2,people:[]},now));
});
