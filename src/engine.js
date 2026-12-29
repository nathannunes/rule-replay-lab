/* Rule Replay Lab: a bounded, synthetic implementation of a historical predicate. */
const SYSTEM = 'http://hl7.org/fhir/sid/cvx';
const AS_OF = '2022-09-15';
const CHECKS = [
  {id:'coverage', name:'Feed completeness', fields:['historyComplete']},
  {id:'birth', name:'Date precision and format', fields:['birthDate']},
  {id:'codes', name:'Code and status mapping', fields:['immunizations']}
];
const STATES = {
  match:'Predicate matches',
  outside:'Predicate does not match',
  unknown:'Insufficient evidence'
};
const scenarios = [
  {id:'clean', label:'Identical clinical facts', note:'The two feeds agree without any translation.', expected:'outside', changed:false, first:null},
  {id:'local-code', label:'Local code, same history', note:'Site B uses its own vocabulary for the same synthetic event.', expected:'outside', changed:true, first:'codes'},
  {id:'date-format', label:'Local date format', note:'Site B writes the date as DD/MM/YYYY with the format explicitly declared.', expected:'match', changed:true, first:'birth'},
  {id:'missing-date', label:'Month-only date', note:'Site B lost the day. The lab does not guess a birthday.', expected:'unknown', changed:true, first:'birth'},
  {id:'incomplete', label:'Empty feed, unknown coverage', note:'A zero-length feed is not proof of no prior event.', expected:'unknown', changed:true, first:'coverage'},
  {id:'unmapped', label:'Unmapped local code', note:'The lab cannot classify this code from the supplied mapping.', expected:'unknown', changed:true, first:'codes'},
  {id:'boundary', label:'At the age boundary', note:'Calendar age is evaluated at a frozen date, not today.', expected:'outside', changed:false, first:null},
  {id:'combined', label:'Date and code drift', note:'Two representational changes mask each other in the naive result.', expected:'outside', changed:true, first:'birth'},
  {id:'ambiguous-status', label:'Status lost in transit', note:'An event without a known completion status cannot settle the predicate.', expected:'unknown', changed:true, first:'codes'},
  {id:'irrelevant', label:'Known nonmatching code', note:'A known, unrelated fixture code is not a matching event.', expected:'match', changed:false, first:null},
];

const clone = x => JSON.parse(JSON.stringify(x));
const event = (code='03', system=SYSTEM, status='completed') => ({status,vaccineCode:{coding:[{system,code}]}});
const PAD = n => String(n).padStart(2,'0');

function fixture(id, variant=0) {
  const scenario = scenarios.find(s=>s.id===id);
  if (!scenario || !Number.isInteger(variant) || variant<0 || variant>2) throw new RangeError('Unknown fixture');
  const day=14+variant;
  let date=`2020-09-${PAD(day)}`;
  if(id==='boundary') date=`2021-09-${PAD(16+variant)}`; // one to three days before turning 12 months
  const hasEvent=['clean','local-code','unmapped','combined','ambiguous-status'].includes(id);
  const north={birthDate:date,historyComplete:true,immunizations:hasEvent?[event()]:[]};
  if(id==='irrelevant') north.immunizations=[event('08')]; // only a fixture sentinel for non-match
  const south=clone(north);
  if(id==='local-code'||id==='combined') south.immunizations=[event('S-MMR','urn:synthetic:site-b')];
  if(id==='date-format'||id==='combined'){
    south.birthDate=`${PAD(day)}/09/2020`; south.dateFormat='DMY';
  }
  if(id==='missing-date') south.birthDate='2020-09';
  if(id==='incomplete') delete south.historyComplete;
  if(id==='unmapped') south.immunizations=[event('S-UNLISTED','urn:synthetic:site-b')];
  if(id==='ambiguous-status') delete south.immunizations[0].status;
  return {id, variant, north,south, oracle:scenario.expected, hasRepresentationIssue:scenario.changed,firstIssue:scenario.first};
}

function dateParts(value) {
  const m=typeof value==='string'&&value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m) return null;
  const [y,mon,d]=m.slice(1).map(Number);
  const leap=y%4===0&&(y%100!==0||y%400===0);
  const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  return y>=1900&&y<=2100&&mon>=1&&mon<=12&&d>=1&&d<=days[mon-1]?[y,mon,d]:null;
}

function ageMonths(birth, asOf=AS_OF){
  const b=dateParts(birth), a=dateParts(asOf);
  if(!b||!a||birth>asOf)return null;
  return (a[0]-b[0])*12+a[1]-b[1]-(a[2]<b[2]?1:0);
}

function inspect(record,check){
  if(check==='coverage'){
    const val=record.historyComplete===true&&Array.isArray(record.immunizations);
    return {value:val,signal:val?'ok':'unknown',why:val?'Fixture declares a complete history.':'Completeness is not established.'};
  }
  if(check==='birth'){
    let value=record.birthDate;
    const dmy=record.dateFormat==='DMY'&&typeof value==='string'&&value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if(dmy)value=`${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    const months=ageMonths(value);
    return {value:months,signal:months===null?'unknown':dmy?'mapped':'ok',
      why:months===null?'A valid full date cannot be established.':dmy?'Declared site format translated to ISO.':'Exact calendar age computed.'};
  }
  if(check!=='codes')throw new RangeError('Check is not on the allowlist');
  if(!Array.isArray(record.immunizations)) return {value:null,signal:'unknown',why:'No usable event list.'};
  let count=0, unknown=0, mapped=0;
  for(const e of record.immunizations){
    if(e?.status==='entered-in-error'||e?.status==='not-done')continue;
    const set=e?.vaccineCode?.coding;
    if(e?.status!=='completed'||!Array.isArray(set)||!set.length){unknown++;continue;}
    const known=set.map(c=>{
      if(c?.system===SYSTEM&&['03','94'].includes(c.code))return 'match';
      if(c?.system==='urn:synthetic:site-b'&&c.code==='S-MMR')return 'mapped';
      if(c?.system===SYSTEM&&c.code==='08')return 'other';
      return 'unknown';
    });
    if(known.includes('match'))count++;
    else if(known.includes('mapped')){count++;mapped++;}
    else if(!known.includes('other'))unknown++;
  }
  return {value:{count,unknown},signal:unknown?'unknown':mapped?'mapped':'ok',
    why:unknown?'At least one event cannot be classified.':mapped?'An explicit synthetic crosswalk recovered a matching event.':'Known fixture codes and statuses checked.'};
}

function raw(record){
  // Intentionally brittle comparison, not a clinical implementation.
  const m=ageMonths(record.birthDate);
  const n=(record.immunizations||[]).filter(e=>e?.status==='completed'&&
    e.vaccineCode?.coding?.some(c=>c.system===SYSTEM&&['03','94'].includes(c.code))).length;
  return m!==null&&m>=12&&m<47&&n===0?'match':'outside';
}

function guarded(record){
  const evidence=Object.fromEntries(CHECKS.map(({id})=>[id,inspect(record,id)]));
  const m=evidence.birth.value, code=evidence.codes.value;
  // A known disqualifying value settles this narrow predicate even if other inputs are unknown.
  const verdict=(m!==null&&(m<12||m>=47))||code?.count>0?'outside':
    m!==null&&evidence.coverage.value&&code?.unknown===0?'match':'unknown';
  return {verdict,evidence};
}

const different=(a,b,id)=>CHECKS.find(c=>c.id===id).fields.some(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]))
  || (id==='birth'&&a.dateFormat!==b.dateFormat);

function triage(pair,adaptive){
  const order=CHECKS.map(c=>c.id);
  if(adaptive) order.sort((a,b)=>Number(different(pair.north,pair.south,b))-Number(different(pair.north,pair.south,a)));
  const trace=[];
  for(const id of order){
    const north=inspect(pair.north,id), south=inspect(pair.south,id);
    const found=north.signal!==south.signal||JSON.stringify(north.value)!==JSON.stringify(south.value);
    trace.push({id,signal:south.signal,found});
    if(found)break; // compare effort to the first evidence-bearing difference, not complete audit cost
  }
  return {trace,detected:trace.some(t=>t.found),checks:trace.length};
}

function compare(pair){
  return {
    north:{raw:raw(pair.north), ...guarded(pair.north)},
    south:{raw:raw(pair.south), ...guarded(pair.south)},
    fixed:triage(pair,false), adaptive:triage(pair,true)
  };
}

function benchmark(){
  const rows=scenarios.flatMap(({id})=>[0,1,2].map(v=>{
    const pair=fixture(id,v), run=compare(pair);
    return {id,v,actualIssue:pair.hasRepresentationIssue,oracle:pair.oracle,
      verdict:run.south.verdict,raw:run.south.raw,
      fixed:run.fixed,adaptive:run.adaptive};
  }));
  const score=key=>({
    found:rows.filter(r=>r.actualIssue&&r[key].detected).length,
    falseFlags:rows.filter(r=>!r.actualIssue&&r[key].detected).length,
    probes:rows.reduce((sum,r)=>sum+r[key].checks,0)
  });
  return {count:rows.length,changed:rows.filter(r=>r.actualIssue).length,
    matched:rows.filter(r=>r.oracle===r.verdict).length,
    rawMatched:rows.filter(r=>r.oracle===r.raw).length,
    fixed:score('fixed'),adaptive:score('adaptive'),rows};
}

const Replay = {AS_OF,CHECKS,STATES,scenarios,fixture,inspect,raw,guarded,compare,benchmark,ageMonths};
if(typeof module!=='undefined')module.exports=Replay;
