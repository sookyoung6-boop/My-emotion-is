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
  return {textContent:'',innerHTML:'',hidden:false,style:{setProperty(){}},setAttribute(k,v){attrs[k]=String(v)},hasAttribute:k=>k in attrs,getAttribute:k=>attrs[k],removeAttribute(k){delete attrs[k]},
   insertAdjacentHTML(_,s){this.innerHTML+=s},classList:{contains:k=>classes.has(k),add:k=>classes.add(k),remove:k=>classes.delete(k),toggle(k,v){if(v===undefined)v=!classes.has(k);v?classes.add(k):classes.delete(k)}}}
 }
 const get=s=>nodes[s]??=element();
 const ctx={document:{getElementById:k=>get('#'+k),querySelector:s=>s==='#home svg.hdr'?null:get(s),querySelectorAll:()=>[],documentElement:get('html'),body:get('body'),addEventListener(k,v){(events[k]??=[]).push(v)}},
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
 return {...ctx.window.__mei,...ctx.window.testApi,db,fail,warnings,click,type,intensity,restore,choose,get,hide:win.pagehide,read:()=>JSON.parse(db.get('mei2'))}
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
 const hooks={},deleted=[];vm.runInNewContext(fs.readFileSync(path.join(__dirname,'sw.js'),'utf8'),{self:{addEventListener(k,v){hooks[k]=v},clients:{claim(){}}},caches:{async keys(){return ['mei-v15-launch-1','mei-v1.1-records-1','other-app']},delete(k){deleted.push(k)}}});
 await hooks.activate({waitUntil:p=>p});assert.deepEqual(deleted,['mei-v15-launch-1'])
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
