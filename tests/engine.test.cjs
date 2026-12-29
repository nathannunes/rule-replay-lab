const test=require('node:test');
const assert=require('node:assert/strict');
const {fixture,ageMonths,inspect,raw,guarded,compare,benchmark,scenarios}=require('../src/engine.js');
const copy=x=>JSON.parse(JSON.stringify(x));

test('calendar age uses an exact, frozen date including boundary and leap handling',()=>{
  assert.equal(ageMonths('2021-09-15'),12);
  assert.equal(ageMonths('2021-09-16'),11);
  assert.equal(ageMonths('2018-10-15'),47);
  assert.equal(ageMonths('2018-10-16'),46);
  assert.equal(ageMonths('2020-02-29','2021-02-28'),11);
  for(const x of ['2020-09','2021-02-29','2021-09-31','2099-01-01',null])assert.equal(ageMonths(x),null);
});

test('one local code changes the brittle verdict but not the guarded verdict',()=>{
  const r=compare(fixture('local-code'));
  assert.equal(r.north.raw,'outside'); assert.equal(r.south.raw,'match');
  assert.equal(r.north.verdict,r.south.verdict);
  assert.equal(r.south.evidence.codes.signal,'mapped');
  assert.equal(r.adaptive.trace[0].id,'codes');
  assert.equal(r.adaptive.checks,1);
  assert.equal(r.fixed.checks,3);
});

test('explicit date format normalizes; missing or unlabeled precision is not invented',()=>{
  const p=fixture('date-format');
  assert.equal(guarded(p.south).verdict,'match');
  assert.equal(raw(p.south),'outside');
  const noFormat=copy(p.south);delete noFormat.dateFormat;
  assert.equal(guarded(noFormat).verdict,'unknown');
  assert.equal(guarded(fixture('missing-date').south).verdict,'unknown');
});

test('unknown coverage, absent code, and missing status are not equivalent to no history',()=>{
  for(const id of ['incomplete','unmapped','ambiguous-status'])
    assert.equal(guarded(fixture(id).south).verdict,'unknown',id);
  const p=fixture('local-code').south;
  delete p.immunizations[0].vaccineCode;
  assert.equal(guarded(p).verdict,'unknown');
});

test('a known disqualifying event can settle the predicate without guessing the date',()=>{
  const record=fixture('clean').south;
  record.birthDate='';
  assert.equal(guarded(record).verdict,'outside');
});

test('invalid status and unsupported code system cannot promote a synthetic alias',()=>{
  const p=fixture('local-code').south;
  p.immunizations[0].vaccineCode.coding[0].system='urn:unrelated';
  assert.equal(guarded(p).verdict,'unknown');
  p.immunizations[0].status='entered-in-error';
  assert.equal(guarded(p).verdict,'match');
});

test('two encoding changes can mask a brittle failure; result parity is not proof of clean data',()=>{
  const r=compare(fixture('combined'));
  assert.equal(r.north.raw,r.south.raw);
  assert.equal(r.adaptive.detected,true);
  assert.equal(r.south.evidence.codes.signal,'mapped');
  assert.equal(r.south.evidence.birth.signal,'mapped');
});

test('no input mutations, unsupported probes and fixture IDs fail closed',()=>{
  const pair=fixture('local-code');
  const before=JSON.stringify(pair);
  compare(pair);
  assert.equal(JSON.stringify(pair),before);
  assert.throws(()=>inspect(pair.south,'shell'),RangeError);
  assert.throws(()=>fixture('fake'),RangeError);
  assert.throws(()=>fixture('clean',3),RangeError);
});

test('all fixture oracles reproduce; adaptive changes order, not ruling; exact benchmark is stable',()=>{
  assert.equal(scenarios.length,10);
  const report=benchmark();
  assert.deepEqual(report,benchmark());
  assert.deepEqual({count:report.count,matched:report.matched,rawMatched:report.rawMatched},{count:30,matched:30,rawMatched:12});
  assert.deepEqual(report.fixed,{found:21,falseFlags:0,probes:75});
  assert.deepEqual(report.adaptive,{found:21,falseFlags:0,probes:48});
  for(const row of report.rows){
    assert.equal(row.verdict,row.oracle);
    assert.equal(row.fixed.detected,row.adaptive.detected);
  }
});
