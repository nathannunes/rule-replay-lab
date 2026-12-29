(() => {
  const {scenarios, CHECKS, STATES, fixture, compare, benchmark} = Replay;
  const get=id=>document.getElementById(id);
  const scenariosControl=get('scenario'), variant=get('variant');
  let timeout;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  for(const item of scenarios){
    const option=document.createElement('option');
    option.value=item.id;option.textContent=item.label;scenariosControl.append(option);
  }
  scenariosControl.value='local-code';

  function make(parent, tag, text){
    const node=document.createElement(tag);
    node.textContent=text;
    parent.append(node);
    return node;
  }
  function stage(index){
    for(const node of document.querySelectorAll('.stage-step')){
      const step=Number(node.dataset.step);
      node.classList.toggle('active',step===index);
      node.classList.toggle('past',step<index);
      if(step===index)node.setAttribute('aria-current','step');
      else node.removeAttribute('aria-current');
    }
  }
  function paint(pair, run) {
    for(const site of ['north','south']){
      for(const [suffix,result] of [['Raw',run[site].raw],['Safe',run[site].verdict]]) {
        const output=get(site+suffix);
        output.textContent=STATES[result];
        output.dataset.state=result;
      }
      get(site+'Input').textContent=JSON.stringify(pair[site],null,2);
    }
    const verdict=get('verdict');
    if(run.south.verdict==='unknown')verdict.textContent='South cannot be evaluated safely from this fixture. Missing information is not a negative result.';
    else if(run.north.raw!==run.south.raw&&run.north.verdict===run.south.verdict)
      verdict.textContent='The brittle reader disagrees across sites. The guarded reader recovers the same verdict.';
    else if(run.adaptive.detected)verdict.textContent='The agent found a representation difference, even though the visible predicate result did not flip across sites.';
    else verdict.textContent='No evidence-bearing difference for this predicate in this pair.';
    const trace=get('trace');
    trace.replaceChildren();
    for(const probe of run.adaptive.trace){
      const check=CHECKS.find(c=>c.id===probe.id);
      make(trace,'li',check.name+(probe.found?' · difference found':' · no difference'));
    }
    get('probeCounts').textContent=`Checks to first clue or exhaustion: fixed ${run.fixed.checks}, adaptive ${run.adaptive.checks}.`;
    const audit=get('evidence');
    audit.replaceChildren();
    for(const check of CHECKS){
      const entry=run.south.evidence[check.id];
      make(audit,'li',`${check.name}: ${entry.why}`);
    }
  }

  function replay(animate=false) {
    clearTimeout(timeout);
    const selected=scenarios.find(s=>s.id===scenariosControl.value);
    const pair=fixture(selected.id,Number(variant.value));
    const result=compare(pair);
    get('caseNote').textContent=selected.note;
    const board=document.querySelector('.board');
    board.classList.remove('flash');
    if(!animate||motion.matches){
      stage(3);paint(pair,result);return;
    }
    const clear=['northRaw','northSafe','southRaw','southSafe','verdict','probeCounts','northInput','southInput'];
    for(const id of clear){get(id).textContent='';delete get(id).dataset.state;}
    get('trace').replaceChildren();get('evidence').replaceChildren();
    stage(1);
    timeout=setTimeout(()=>{
      stage(2);
      timeout=setTimeout(()=>{stage(3);paint(pair,result);board.classList.add('flash');},450);
    },360);
  }
  scenariosControl.addEventListener('change',()=>replay(false));
  variant.addEventListener('change',()=>replay(false));
  get('run').addEventListener('click',()=>replay(true));
  const score=benchmark(), panel=get('scores');
  for(const [value,label] of [
    [`${score.matched}/${score.count}`,'Guarded reader matched the fixture labels'],
    [`${score.adaptive.found}/${score.changed}`,'Planted representation issues found by both'],
    [`${score.fixed.probes} → ${score.adaptive.probes}`,'First-clue checks: fixed vs. adaptive'],
  ]){
    const box=make(panel,'div','');make(box,'strong',value);make(box,'span',label);
  }
  replay();
})();
