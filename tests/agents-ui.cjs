/* npm install --no-save jsdom@26.1.0; JSDOM_PATH may point to a separate QA install. */
const {JSDOM,ResourceLoader,VirtualConsole}=require(process.env.JSDOM_PATH||'jsdom');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
class Loader extends ResourceLoader{fetch(url){const u=new URL(url);if(u.origin==='http://localhost')return Promise.resolve(fs.readFileSync(path.join(root,u.pathname)));return null;}}
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(fs.readFileSync(root+'/index.html','utf8'),{url:'http://localhost/',runScripts:'dangerously',resources:new Loader(),pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.HTMLCanvasElement.prototype.getContext=()=>null;w.matchMedia=()=>({matches:false,addEventListener(){}});w.fetch=async()=>{throw Error('Network disabled for QA')};w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};w.confirm=()=>true;
 w.localStorage.setItem('pra.workflows.v1.local.agents',JSON.stringify([{id:'custom-existing',name:'שלי',instructions:'בדוק לשונית'}]));
}});
(async()=>{
 await new Promise(r=>dom.window.addEventListener('load',r));await new Promise(r=>setTimeout(r,20));
 const w=dom.window,$=id=>w.document.getElementById(id),W=w.PRAWorkflows;
 w.eval('Router.enterApp(); Router.to("workflows"); App.hasKey=()=>true;');
 assert.equal($('p-agent-type').options.length,11);assert.equal(W.customAgents()[0].id,'custom-existing');
 $('p-agent-type').value='agent-evidence';$('agent-language').value='en';$('p-agent-facts').value='Map the attached contract';$('p-agent-consent').checked=true;
 const file={name:'contract.txt',size:100,text:async()=> 'Contract dated 2026-01-01. Amount 1000 ILS.'};Object.defineProperty($('p-agent-file'),'files',{configurable:true,value:[file]});
 let n=0;w.__send=async o=>{assert.match(o.system,/Output user-facing text in English/);return JSON.stringify(++n===1?{type:'tool',name:'read_source',args:{id:0}}:{type:'finish',text:'Contract dated 2026-01-01. Source: contract.txt.'});};w.eval('Api.send=o=>window.__send(o)');await W.run();
 assert.equal(W.getSelected().status,'ready');assert.equal($('p-agent-output').dir,'ltr');assert.match($('p-agent-history').textContent,/contract|ממתין/);assert.equal(W.getSelected().calls,2);
 w.eval('Workspace.show=d=>{window.__draft=d}');W.edit();assert.equal(w.__draft.dir,'ltr');assert.match(w.__draft.html,/contract.txt/);
 W.newJob();Object.defineProperty($('p-agent-file'),'files',{configurable:true,value:[]});$('p-agent-type').value='custom-existing';$('agent-language').value='he';$('p-agent-facts').value='בדוק';$('p-agent-consent').checked=true;n=0;
 w.__send=async()=>JSON.stringify(++n===1?{type:'ask',text:'מה הטקסט לבדיקה?'}:{type:'finish',text:'נוסח מתוקן'});await W.run();assert.equal(W.getSelected().status,'waiting');assert.equal($('agent-question-panel').hidden,false);assert.equal($('agent-resume').disabled,false);$('agent-answer').value='הטקסט שלי';await $('agent-resume').onclick();assert.equal(W.getSelected().status,'ready');assert.equal($('p-agent-output').dir,'rtl');
 W.newJob();$('p-agent-type').value='agent-forecast';$('agent-language').value='en';$('p-agent-facts').value='Create forecast';$('p-agent-consent').checked=true;n=0;const a={revenue:100000,growth:5,cost:40,operating:20000,depreciation:1000,interest:2000,tax:20,investment:50000,discount:5};
 w.__send=async()=>JSON.stringify(++n===1?{type:'tool',name:'forecast',args:{assumptions:a}}:{type:'finish',text:'Net profit is ILS 29,600.'});await W.run();assert.equal(W.getSelected().status,'ready');assert.equal($('agent-xlsx').hidden,false);assert.equal(W.getSelected().artifact.name,'Financial forecast');
 w.eval('Doc.download=(blob,name)=>{window.__download={size:blob.size,name}}');await $('agent-xlsx').onclick();assert.equal(w.__download.name,'Paralegal-Agent-Results.xlsx');assert.ok(w.__download.size>1000);$('agent-apply-finance').onclick();assert.equal($('fin-revenue').value,'100000');assert.equal($('fin-tax').value,'20');
 W.newJob();$('p-agent-type').value='agent-language';$('p-agent-facts').value='Text';$('p-agent-consent').checked=true;let resolve;w.__send=()=>new Promise(r=>resolve=r);const pending=W.run();await new Promise(r=>setTimeout(r,0));W.cancelRequested=true;resolve(JSON.stringify({type:'finish',text:'Cancelled text'}));await pending;assert.equal(W.getSelected().status,'cancelled');assert.equal(W.busy,false);
 W.newJob();$('p-agent-facts').value='Text';$('p-agent-consent').checked=true;w.__send=()=>new Promise(r=>resolve=r);const changed=W.run();await new Promise(r=>setTimeout(r,0));w.eval('Account.session={user:{id:"other-account"}}');W.refreshAgents();resolve(JSON.stringify({type:'finish',text:'Must not leak'}));await changed;assert.equal(W.jobs().length,0);assert.equal($('p-agent-output-panel').hidden,true);assert.equal(W.selected,null);
 assert.deepEqual(errors,[]);console.log('PASS: full-page DOM integration, preserved custom agent, bilingual output/editor, source tools, clarification/resume, XLSX download, explicit forecast apply, cancellation and account isolation (mock model; no paid API calls)');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>dom.window.close());
