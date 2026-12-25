// node --test v11.test.cjs (no network access, synthetic records only)
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const page=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const code=page.split('<script>')[1].split('</script>')[0].replace('window.__mei=', 'window.testApi={inspectBackup,snapshot,applyBackup,flushDraft,removeRecord,wipeRecords,saveCurrent,makeRecord,renderRec,readDraft};window.__mei=');
const original={v:2,id:'old',ts:1700000000000,updated:1700000000100,primary:'hurt',fams:[{k:'hurt',int:4,words:['서운하다'],free:'속상함'}],note:'원본 🌱',where:['집'],what:['연락이나 답이 오지 않았다'],needs:['관심'],thought:'예전 생각',custom:'preserve'};
const newer={...original,note:'바뀐 메모',updated:original.updated+20};
const addition={...original,id:'extra',ts:original.ts+500};
const seed=(rows=[original])=>new Map([['mei2',JSON.stringify(rows)]]);
function run(db=seed()){
 const nodes={},events={},win={},warnings=[],fail=new Set(),timeouts=new Map();let id=0;
 function element(){
  const attrs={},classes=new Set();
  return {getBoundingClientRect(){return {top:10,bottom:400}},textContent:'',innerHTML:'',hidden:false,style:{setProperty(){}},setAttribute(k,v){attrs[k]=String(v)},hasAttribute:k=>k in attrs,getAttribute:k=>attrs[k],removeAttribute(k){delete attrs[k]},
   insertAdjacentHTML(_,s){this.innerHTML+=s},classList:{contains:k=>classes.has(k),add:k=>classes.add(k),remove:k=>classes.delete(k),toggle(k,v){if(v===undefined)v=!classes.has(k);v?classes.add(k):classes.delete(k)}}}
 }
 const get=s=>nodes[s]??=element();
 const ctx={innerHeight:840,document:{getElementById:k=>get('#'+k),querySelector:s=>s==='#home svg.hdr'?null:get(s),querySelectorAll:()=>[],documentElement:get('html'),body:get('body'),addEventListener(k,v){(events[k]??=[]).push(v)}},
 window:{addEventListener(k,v){win[k]=v},scrollTo(){}},FileReader:class{readAsText(s){this.result=s;this.onload()}},location:{protocol:'https:',search:''},history:{pushState(){},replaceState(){}},navigator:{userAgent:'test'},Image:class{},setTimeout(fn){timeouts.set(++id,fn);return id},clearTimeout(i){timeouts.delete(i)},alert:m=>warnings.push(m),confirm:()=>true,localStorage:{setItem(k,v){if(fail.has(k))throw Error('Full');db.set(k,v)},getItem:k=>db.get(k)??null,removeItem(k){db.delete(k)}}};
 vm.runInNewContext(code,ctx);
 function event(type,t){for(const fn of events[type])fn({target:t,preventDefault(){}})}
 function click(key,val='',more={}){
  let b=element();b.setAttribute('data-'+key,val);Object.entries(more).forEach(([k,v])=>b.setAttribute(k,v));
  b.closest=s=>s==='button'||s.split(',').includes('[data-'+key+']')?b:null;
  event('click',b);return b
 }
 function type(key,value){
  let b=element();b.classList.add('ta');b.setAttribute('data-f',key);b.value=value;event('input',b)
 }
 function intensity(value){
  let b=element();b.type='range';b.value=String(value);b.closest=k=>k==='#fam';event('input',b)
 }
 function restore(r){event('change',{id:'impf',files:[JSON.stringify(r)]})}
 function choose(){
  ctx.window.__mei.go('fam','hurt');click('use','hurt|서운하다');ctx.window.__mei.go('understand')
 }
 function tapWord(w,gl='뜻'){
  const b=element();b.setAttribute('data-w',w);b.setAttribute('data-g',gl);
  b.closest=s=>s==='button'||s==='.wc'?b:null;event('click',b);
  return get('#detail')
 }
 return {tapWord,...ctx.window.__mei,...ctx.window.testApi,db,fail,warnings,click,type,intensity,restore,choose,get,hide:win.pagehide,read:()=>JSON.parse(db.get('mei2'))}
}
test('opening an existing journal does not migrate it, including legacy fields',()=>{
 const legacy={ts:1660000000000,fams:[{k:'fear',words:['두렵다']}]}
 const db=seed([original,legacy]),raw=db.get('mei2'),a=run(db);
 a.go('archive');assert.equal(db.get('mei2'),raw);assert.equal(a.load()[1].fams[0].k,'anx');
 a.choose();a.click('save');assert.deepEqual(a.read().slice(0,2),[original,legacy]);assert.equal(run(db).load().length,3)
});
test('write failure does not replace prior data or clear draft, retry creates exactly one entry',()=>{
 const a=run();a.choose();a.type('note','저장 연습');a.go('result');a.fail.add('mei2');
 let b=a.click('save');assert.match(b.textContent,/재시도/);assert.equal(a.draft().note,'저장 연습');assert.deepEqual(a.read(),[original]);assert.match(a.get('#save-help').innerHTML,/내려받기/);
 a.fail.clear();a.click('save');a.click('save');assert.equal(a.read().length,2);assert.equal(a.read()[1].note,'저장 연습')
});
test('visibility flush and reloading all context fields and intensity',()=>{
 let a=run();a.choose();a.go('fam','hurt');a.intensity(9);a.go('understand');a.click('where','집');a.click('what','연락이나 답이 오지 않았다');a.click('need','관심');a.type('note','메모');a.type('thought','생각');a.hide();
 let d=run(a.db).draft();assert.equal(d.fams[0].int,9);assert.equal(d.where[0],'집');assert.equal(d.what[0],'연락이나 답이 오지 않았다');assert.equal(d.needs[0],'관심');assert.equal(d.note,'메모');assert.equal(d.thought,'생각')
});
test('editing across reload preserves the previous draft and unrecognized metadata',()=>{
 const a=run();a.choose();a.type('note','하던 일');a.hide();a.go('archive');a.click('edit','old');a.type('note','수정');a.hide();
 const b=run(a.db);assert.equal(b.draft().editId,'old');assert.equal(b.draft().note,'수정');b.fail.add('mei2');b.go('result');b.click('save');assert.deepEqual(b.read(),[original]);b.fail.clear();b.click('save');assert.equal(b.read()[0].note,'수정');assert.equal(b.read()[0].custom,'preserve');assert.equal(b.read().length,1);assert.equal(b.draft().note,'하던 일')
});
test('changing emotion keeps previous context visible and removable',()=>{
 const a=run();a.choose();a.click('what','연락이나 답이 오지 않았다');a.go('cards');a.click('rm','hurt|서운하다');a.click('use','joy|신나다');a.go('understand');
 assert.match(a.get('#understand').innerHTML,/연락이나 답이 오지 않았다/);a.go('result');assert.match(a.get('#result').innerHTML,/연락이나 답이 오지 않았다/);a.go('understand');a.click('unpick','what',{'data-idx':'0'});a.click('save');assert.deepEqual(a.read()[1].what,[])
});
test('invalid backups do not write a single record',()=>{
 const a=run();a.go('archive');
 for(const r of [[addition,{...original,fams:[...original.fams,{k:'future'}]}],[addition,addition],[{...addition,ts:-1}],[{...addition,fams:[{...original.fams[0],int:12}]}],[{...addition,needs:'text'}],{app:'other',records:[addition]},{version:3,records:[addition]}]){
 a.restore(r);a.applyBackup();assert.deepEqual(a.read(),[original]);assert.equal(a.db.has('mei2.beforeImport'),false)}
});
test('valid backup preview only, default keep, idempotent repeat and explicit replacement',()=>{
 const a=run();a.go('archive');let raw=a.db.get('mei2');let file={app:'my-emotion-is',version:2,records:[newer,addition]};
 a.restore(file);assert.equal(a.db.get('mei2'),raw);a.applyBackup();assert.deepEqual(a.read(),[original,addition]);assert.equal(a.db.get('mei2.beforeImport'),raw);
 a.restore(file);a.applyBackup();assert.deepEqual(a.read(),[original,addition]);
 a.restore(file);a.get('#restore-0').value='replace';a.applyBackup();assert.deepEqual(a.read(),[newer,addition]);assert.deepEqual(JSON.parse(a.db.get('mei2.beforeImport')),[original,addition])
});
test('conflicting edit and delayed import cannot overwrite changes from another window',()=>{
 let a=run();a.go('archive');a.click('edit','old');a.db.set('mei2',JSON.stringify([newer]));a.go('result');a.click('save');assert.deepEqual(a.read(),[newer]);
 a.go('archive');a.restore([addition]);a.db.set('mei2',JSON.stringify([original]));a.applyBackup();assert.deepEqual(a.read(),[original])
});
test('broken existing data stays byte-identical and guarded',()=>{
 const a=run();a.db.set('mei2','[{');a.go('archive');assert.match(a.get('#reclist').innerHTML,/원본/);a.choose();a.go('result');a.click('save');assert.equal(a.db.get('mei2'),'[{')
});
test('no write without the pre-import copy, or if quota is full',()=>{
 for(const key of ['mei2.beforeImport','mei2']){
  const a=run();a.go('archive');a.fail.add(key);a.restore([addition]);a.applyBackup();assert.deepEqual(a.read(),[original])
 }
});
test('failed individual and full delete retain old records and backup',()=>{
 let a=run();a.go('archive');a.fail.add('mei2');a.db.set('mei2.beforeImport','[]');a.removeRecord('old');a.wipeRecords({_original:a.db.get('mei2'),removeAttribute(){}});assert.equal(a.warnings.length,2);assert.deepEqual(a.read(),[original]);assert(a.db.has('mei2.beforeImport'))
});
test('service worker only cleans old app caches',async()=>{
 const hooks={},deleted=[];vm.runInNewContext(fs.readFileSync(path.join(__dirname,'sw.js'),'utf8'),{self:{addEventListener(k,v){hooks[k]=v},clients:{claim(){}}},caches:{async keys(){return ['mei-v15-launch-1','mei-v1.1-records-1','mei-v1.2-words-1','mei-v1.3-reflect-1','mei-v1.3.1-inline-1','other-app']},delete(k){deleted.push(k)}}});
 await hooks.activate({waitUntil:p=>p});assert.deepEqual(deleted,['mei-v15-launch-1','mei-v1.1-records-1','mei-v1.2-words-1','mei-v1.3-reflect-1'])
});
test('partially unknown records stay intact alongside a read-only list of known records',()=>{
 const db=seed([original,{...addition,fams:[{k:'future',words:['x']}]}]),raw=db.get('mei2'),a=run(db);
 a.go('archive');assert.match(a.get('#reclist').innerHTML,/원본 🌱/);assert.equal(a.snapshot(),null);assert.equal(db.get('mei2'),raw)
});
test('canceling an edit restores the original draft and leaves journal untouched',()=>{
 const a=run();a.choose();a.type('note','새 초안');a.go('archive');a.click('edit','old');a.type('note','취소할 입력');a.go('archive');
 assert.equal(run(a.db).draft().note,'새 초안');assert.deepEqual(a.read(),[original])
});
test('full deletion clears draft, previous copy and records after successful write',()=>{
 const a=run();a.choose();a.go('me');a.db.set('mei2.beforeImport',JSON.stringify([original]));a.wipeRecords({_original:a.db.get('mei2'),removeAttribute(){}});
 assert.deepEqual(a.read(),[]);assert.equal(a.db.has('mei2.beforeImport'),false);assert.equal(a.db.has('mei2draft'),false)
});
test('loading and saving after 300 existing entries keeps all earlier data',()=>{
 const rows=Array.from({length:300},(_,i)=>({...original,id:'r'+i,ts:original.ts+i})),a=run(seed(rows));
 a.go('patterns');a.go('me');a.choose();a.go('result');a.click('save');assert.deepEqual(a.read().slice(0,300),rows);assert.equal(a.read().length,301)
})

// v1.2 naming, representative words and backwards compatibility
function review(a,i,kind='pair'){
 const box=a.get('#word-review');
 let inputs;
 box.showModal=function(){
  this.open=true;
  inputs=Array.from(this.innerHTML.matchAll(/<input type="checkbox" [^>]+>/g),m=>({checked:m[0].includes('checked')}));
 };
 box.close=function(){this.open=false};
 box.querySelectorAll=()=>inputs;
 a.click(kind,String(i));assert.equal(box.open,true);
 return inputs
}
test('23 pairs appear inline from both sides, with no comparison rows in the resting screen',()=>{
 const a=run(),ids=new Map();let count=0;
 for(const k of 'joy excite calm sad hurt empty anx pressure irrit anger unfair stuck confused tired shame sorry'.split(' ')){
  a.go('fam',k);const h=a.get('#fam').innerHTML;
  assert(!/lookpair|data-pair=|비교/.test(h));assert(h.includes('뜻 보기'));
  for(const m of h.matchAll(/class="wc( hp)?" data-w="([^"]+)" data-g="([^"]+)"/g)){
   count++;const dt=a.tapWord(m[2],m[3]);
   assert(!dt.hidden&&dt.innerHTML.includes(m[3]));assert.equal(!!m[1],dt.innerHTML.includes('pairbox'));
   assert.equal(a.draft().fams.flatMap(f=>f.words).join(),m[2]);
   for(const pair of dt.innerHTML.matchAll(/data-pair="(\d+)"/g)){
    const id=pair[1];ids.set(id,(ids.get(id)||0)+1);
    const before=a.db.get('mei2draft');const inputs=review(a,id);
    assert.equal(inputs.length,2);a.click('both');a.click('dismiss');assert.equal(a.db.get('mei2draft'),before)
   }
   a.tapWord(m[2]);assert(dt.hidden);assert.equal(dt.innerHTML,'')
  }
 }
 assert.equal(count,238);assert.equal(ids.size,23);assert([...ids.values()].every(n=>n===2));assert.deepEqual(a.read(),[original])
});
test('the explanation opens without a popup and does not add the other word',()=>{
 const a=run();a.go('fam','hurt');const dt=a.tapWord('서운하다');
 assert(!a.get('#word-review').open);assert(dt.innerHTML.includes('섭섭하다'));assert(dt.innerHTML.includes('인사 한마디'));
 assert(dt.innerHTML.includes('실망스럽다'));assert(!dt.innerHTML.includes('비교'));
 a.go('result');a.click('save');assert.deepEqual(a.read()[1].fams[0].words,['서운하다']);assert.deepEqual(a.read()[0],original)
});
test('replace only one word, keep intensity and unrelated choices, pick both or neither explicitly',()=>{
 const a=run();a.choose();a.click('use','hurt|야속하다');a.intensity(8);
 let c=review(a,0);assert.deepEqual(c.map(x=>x.checked),[true,false]);c[0].checked=false;c[1].checked=true;a.click('accept');
 assert.deepEqual(JSON.parse(a.db.get('mei2draft')).fams[0],{k:'hurt',free:'',words:['야속하다','섭섭하다'],int:8});
 c=review(a,0);a.click('both');a.click('accept');assert.equal(a.draft().fams[0].words.length,3);
 c=review(a,0);c.forEach(x=>x.checked=false);a.click('accept');assert.equal(a.draft().fams[0].words.join(),'야속하다')
});
test('reading a group is optional, changing a staged choice does not alter the draft on cancel',()=>{
 const a=run();a.go('fam','hurt');const c=review(a,0,'look');assert.equal(c.length,4);
 c[1].checked=true;a.click('dismiss');assert.equal(a.draft().fams[0].words.length,0);
 review(a,0,'look')[1].checked=true;a.click('accept');assert.equal(a.draft().fams[0].words.join(),'섭섭하다')
});
test('a comparison across two families picks correct keys and both retain their own intensities',()=>{
 const a=run();a.go('fam','sad');a.intensity(3);review(a,1);a.click('both');a.click('accept');
 a.go('result');a.click('head','1');a.click('save');
 let x=a.read()[1];assert.deepEqual(x.fams.map(f=>[f.k,f.words[0],f.int]),[['sad','허탈하다',3],['empty','허무하다',6]]);assert.equal(x.primary,'empty');assert.equal(x.primaryWord,'허무하다')
});
test('headline survives reload, save, editing and import; a headline-only change counts as a conflict',()=>{
 let a=run();a.choose();a.click('use','hurt|섭섭하다');a.go('result');a.click('head','1');
 let b=run(a.db);b.go('result');assert.match(b.get('#result').innerHTML,/서운함 감정 카드: 섭섭하다, 서운하다/);b.click('save');
 const rec=b.read()[1];assert.equal(rec.primaryWord,'섭섭하다');assert.deepEqual(rec.fams[0].words,['서운하다','섭섭하다']);
 let z=run();z.go('archive');z.restore([rec]);z.applyBackup();z.go('archive');assert.match(z.get('#reclist').innerHTML,/섭섭하다 · 서운하다/);
 z.click('edit',rec.id);z.go('result');assert.match(z.get('#result').innerHTML,/서운함 감정 카드: 섭섭하다, 서운하다/);
 z.click('head','0');z.click('save');z.go('archive');z.restore([rec]);assert.match(z.get('#restore-preview').innerHTML,/restore-0/);
 assert.deepEqual(z.read()[0],original)
});
test('free text and duplicate spellings are counted once in a family and removed intentionally',()=>{
 const a=run();a.choose();a.draft().fams[0].free='서운하다';a.go('result');assert.match(a.get('#result').innerHTML,/고른 말 1개/);
 a.go('cards');a.click('rm','hurt|서운하다');assert.equal(a.draft().fams[0].free,'');assert.equal(a.draft().fams[0].words.length,0)
});
test('legacy homographs remain distinct in the poster, tray, history, vocabulary and Me, raw data unchanged',()=>{
 const rows=Array.from({length:8},(_,i)=>({id:'s'+i,ts:Date.now()-i*1000,fams:[{k:i%2?'joy':'pressure',words:['벅차다']}]}));
 const db=seed(rows),a=run(db);a.click('use','joy|벅차다');a.click('use','pressure|벅차다');
 for(const [screen,el] of [['cards','#tray'],['result','#result'],['archive','#reclist'],['patterns','#patlist'],['me','#melist']]){
  a.go(screen);const s=a.get(el).innerHTML;assert(s.includes('벅차다(감동)')&&s.includes('벅차다(부담)'),screen)
 }
 a.click('save');assert.deepEqual(a.read().slice(0,8),rows);assert.deepEqual(a.read()[8].fams.map(f=>f.words[0]),['벅차다','벅차다'])
});
test('vocabulary uses first use across unsorted records and distinguishes multiple words from families',()=>{
 const rows=[{...original,ts:Date.now(),id:'recent'},{...original,ts:Date.now()-18*864e5},...Array.from({length:3},(_,i)=>({...original,id:'two'+i,fams:[{k:'sad',words:['허탈하다']},{k:'empty',words:['허무하다']}]}))];
 for(const order of [rows,rows.slice().reverse()]){
  const a=run(seed(order));a.go('patterns');const html=a.get('#patlist').innerHTML;assert(!html.includes('최근 7일간 처음 쓴 말'));const plain=html.replace(/<[^>]*>/g,'');assert.match(plain,/여러 감정 묶음을 함께 적은 기록 3건/);assert.match(plain,/한 묶음에서 여러 말을 고른 기록 2건/)
 }
});

// v1.3: neutral summaries, record-level counts, read-only supporting entries
function journal13(n,fn=()=>({})){
 return Array.from({length:n},(_,i)=>Object.assign({id:'t'+i,ts:1735000000000+i*1000,
   fams:[{k:'confused',int:5,words:['시원섭섭하다']}],where:['집'],note:'기억'+i},fn(i)))
}
function view13(rows,screen='me'){
 const db=seed(rows),a=run(db),box=a.get('#evidence');
 box.showModal=function(){this.open=true};box.close=function(){this.open=false};
 const html=()=>a.get(screen==='me'?'#melist':'#patlist').innerHTML;
 function facts(){return [...html().matchAll(/data-evidence="(\d+)"><span>([^<]+)<\/span> <b>([^<]+)<\/b>/g)].map(m=>({id:m[1],label:m[2],count:m[3]}))}
 function open(label){
  const fact=facts().find(f=>f.label===label);assert(fact,label);a.click('evidence',fact.id);
  return box.innerHTML
 }
 a.go(screen);return {...a,html,facts,open,box}
}
test('preserves five and eight entry gates and always keeps app information',()=>{
 for(const n of [0,1,4,5,7,8]){
  const r=journal13(n),p=view13(r,'patterns'),m=view13(r);
  assert.equal(p.html().includes('<h3>감정과 상황</h3>'),n>=5);assert.equal(m.html().includes('내 기록 '),n>=8);
  assert(m.html().includes('이 앱에 대해'));assert(m.html().includes('v1.3.1'));
  assert.equal(m.html().includes('힘들었던'),false)
 }
});
test('eight mixed-feeling entries show exact words in context, with notes only in closed details',()=>{
 const rows=journal13(8),a=view13(rows);
 assert(!/힘들었던 때|편안하거나 기뻤던|기억0/.test(a.html()));
 assert(a.facts().some(f=>f.label==='집 · ‘시원섭섭하다’'&&f.count==='8건'));
 const detail=a.open('집 · ‘시원섭섭하다’');
 assert.equal(detail.match(/<details class="moment">/g).length,8);
 assert(detail.indexOf('기억7')<detail.indexOf('기억0'));assert(!detail.includes('data-edit'));
 a.click('ev-close');assert(!a.box.open);assert.equal(a.box.innerHTML,'');
 assert.equal(a.db.get('mei2'),JSON.stringify(rows))
});
test('family links use unique records, include exactly half and skip rare coincidences',()=>{
 const a=view13(journal13(8,i=>({where:i<4?['집','집']:['공원'],what:i<3?['드문 상황']:[],
  needs:i<4?['휴식','휴식']:[],fams:[{k:'joy',words:['신나다','즐겁다']},{k:'hurt',words:['야속하다']}]})),'patterns');
 for(const k of ['기쁨','서운함']){
  for(const tag of ['집','휴식']){
   const label=k+' · '+tag;
   assert(a.facts().some(f=>f.label===label&&f.count==='8건 중 4건'));
   const detail=a.open(label);assert.equal(detail.match(/<details /g).length,4);assert(!detail.includes('기억4'));a.click('ev-close')
  }
 }
 assert(!a.html().includes('드문 상황'));assert(!a.html().includes('그 밖의 감정'));
 assert(a.facts().some(f=>f.label==='기쁨 + 서운함'&&f.count==='8건'))
});
test('word evidence distinguishes meanings even when entries share a date',()=>{
 const a=view13(journal13(8,i=>({fams:[{k:i%2?'pressure':'joy',words:['벅차다']}]})));
 let s=a.open('벅차다(부담)');assert(s.includes('기억7'));assert(!s.includes('기억6'));assert.equal(s.match(/<details /g).length,4);
 a.click('ev-close');s=a.open('집 · ‘벅차다(감동)’');assert(s.includes('기억6'));assert(!s.includes('기억7'))
});
test('reading evidence does not replace or save the draft and navigation closes the dialog',()=>{
 const a=view13(journal13(8));a.choose();a.type('note','미완성');a.hide();a.go('me');
 const before=[...a.db];a.open('시원섭섭하다');a.go('patterns');assert(!a.box.open);assert.deepEqual([...a.db],before);assert.equal(a.draft().note,'미완성')
});
test('a stale summary refreshes before showing evidence and excludes removed records',()=>{
 const rows=journal13(9),a=view13(rows);
 a.db.set('mei2',JSON.stringify(rows.slice(1)));a.open('시원섭섭하다');assert(!a.box.open);assert.equal(a.warnings.length,1);
 const s=a.open('시원섭섭하다');assert(!s.includes('기억0'));assert.equal(s.match(/<details /g).length,8)
});
test('incomplete or conflicting data is never counted as a full journal',()=>{
 for(const bad of [{id:'x',ts:100,fams:[{k:'unknown'}]},original]){
  const rows=journal13(9).concat([original,bad]);
  for(const screen of ['patterns','me']){
   const a=view13(rows,screen);assert(a.html().includes('집계를 멈췄어요'));assert.equal(a.facts().length,0);
   assert.equal(a.db.get('mei2'),JSON.stringify(rows))
  }
 }
});
test('labels, tags, notes and thoughts are escaped; situations do not turn into inferred labels',()=>{
 const a=view13(journal13(8,()=>({fams:[{k:'joy',free:'<내 말>'}],what:['칭찬이나 인정을 받았다'],needs:['<필요>'],note:'<메모>',thought:'<생각>'})));
 const s=a.open('&lt;내 말&gt;');assert(!/<내 말>|<필요>|<메모>|<생각>/.test(a.html()+s));
 assert(s.includes('&lt;메모&gt;'));assert(s.includes('&lt;생각&gt;'));assert(!a.html().includes('성과·인정 관련'))
});
test('recent vocabulary uses earliest timestamp, excludes future dates, and is stable across imports',()=>{
 const d=Date.now();
 const rows=journal13(8,i=>({ts:i===0?d+864e5:i===1?d-20000:i===2?d-5000:d-20*864e5,
  fams:[{k:'joy',free:i===0?'미래':i===2?'새로운 표현':'기존 표현'}]}));
 const p=view13(rows,'patterns'),q=view13(rows.slice().reverse(),'patterns');
 assert.deepEqual(p.facts(),q.facts());assert(p.html().includes('새로운 표현'));assert(!p.html().includes('기존 표현'));assert(!p.html().includes('미래'))
});
test('different words prompt requires two records with different sets, not a reordered mixed feeling',()=>{
 const make=i=>({fams:[{k:'joy',words:i%2?['즐겁다','신나다']:['신나다','즐겁다']}]});
 const rows=journal13(8,make),a=view13(rows);
 assert(!a.html().includes('같은 상황에 고른 여러 말'));
 rows[2].fams=[{k:'hurt',words:['서운하다']}];const b=view13(rows);
 assert(b.html().includes('같은 상황에 고른 여러 말'));const detail=b.open('집');
 assert(detail.includes('서운하다'));assert(detail.includes('즐겁다'));assert.equal(detail.match(/<details /g).length,8)
});
