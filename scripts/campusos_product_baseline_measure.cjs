// Read-only UI timing probe for an already-running isolated preview.
// Requires an existing local Chrome DevTools endpoint and synthetic login values.
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:3036';
const endpoint = process.env.CDP_URL || 'http://127.0.0.1:9338';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function main() {
  const existingSession = process.env.PREVIEW_EXISTING_SESSION === '1';
  if (!existingSession && (!process.env.PREVIEW_EMAIL || !process.env.PREVIEW_PASSWORD)) throw Error('Synthetic preview login required');
  let contextSocket, contextId, contextTarget;
  if (process.env.PREVIEW_FRESH_CONTEXT === '1') {
    const version = await (await fetch(endpoint + '/json/version')).json();
    contextSocket = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((r,j) => {contextSocket.onopen=r; contextSocket.onerror=j});
    let id=0; const waiting=new Map();
    contextSocket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=waiting.get(m.id);if(p){waiting.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result)}}};
    contextSocket.command=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;waiting.set(n,{resolve,reject});contextSocket.send(JSON.stringify({id:n,method,params}))});
    contextId=(await contextSocket.command('Target.createBrowserContext')).browserContextId;
    contextTarget=(await contextSocket.command('Target.createTarget',{url:'about:blank',browserContextId:contextId})).targetId;
  }
  const target = contextId
    ? (await (await fetch(endpoint + '/json/list')).json()).find(t=>t.id===contextTarget)
    : await (await fetch(endpoint + '/json/new?about:blank', {method:'PUT'})).json();
  if (!target) throw Error('No preview target available');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r,j) => {ws.onopen=r; ws.onerror=j});
  let seq=0, phase='setup', pending=new Map(), requests=new Map(), errors=[];
  ws.onmessage=e => {
    const m=JSON.parse(e.data);
    if(m.id) {const p=pending.get(m.id); if(p){pending.delete(m.id); m.error?p.reject(m.error):p.resolve(m.result)};return}
    const p=m.params;
    if(m.method==='Network.requestWillBeSent') requests.set(p.requestId,{phase,url:p.request.url,method:p.request.method,start:p.timestamp});
    if(m.method==='Network.responseReceived') {const q=requests.get(p.requestId);if(q){q.status=p.response.status;q.type=p.type}}
    if(m.method==='Network.loadingFinished'||m.method==='Network.loadingFailed'){const q=requests.get(p.requestId);if(q){q.ms=Math.round((p.timestamp-q.start)*1000);q.failed=m.method==='Network.loadingFailed'?p.errorText:undefined;}}
    if(m.method==='Runtime.exceptionThrown') errors.push({phase,kind:'exception',message:(p.exceptionDetails.exception?.description||p.exceptionDetails.text).slice(0,300)});
    if(m.method==='Runtime.consoleAPICalled'&&p.type==='error') errors.push({phase,kind:'console',message:p.args.map(x=>x.description||x.value||'').join(' ').slice(0,300)});
  };
  function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})}
  async function js(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value}
  async function until(expr){const end=Date.now()+45000;while(Date.now()<end){try{if(await js(expr))return}catch{}await sleep(100)}throw Error('Timed out: '+expr+'; state '+JSON.stringify(await js('({path:location.pathname,text:document.body.innerText.slice(0,250)})').catch(()=>null)))}
  function summary(name,start){const qs=[...requests.values()].filter(q=>q.phase===name);const counts={};for(const q of qs){let u;try{u=new URL(q.url)}catch{continue}const k=q.method+' '+u.pathname;counts[k]=(counts[k]||0)+1}return {phase:name,elapsedMs:Date.now()-start,requests:qs.length,failed:qs.filter(q=>q.failed||q.status>=400).map(q=>({status:q.status,error:q.failed})),repeated:Object.entries(counts).filter(([,n])=>n>1),slow:qs.filter(q=>q.ms>=500).map(q=>({path:new URL(q.url).pathname,ms:q.ms})),errors:errors.filter(e=>e.phase===name)}}
  const results=[];
  try {
    await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
    let start=Date.now();
    if (!existingSession) {
    phase='login-page';await send('Page.navigate',{url:base+'/login'});await until('!!document.querySelector("#login-submit-button") && document.readyState==="complete"');await sleep(2000);results.push(summary(phase,start));
    phase='login-submit';start=Date.now();
    for(const [sel,value] of [['#login-email',process.env.PREVIEW_EMAIL],['#login-password',process.env.PREVIEW_PASSWORD]]) await js(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await js('document.querySelector("#login-submit-button").click()');await until('location.pathname==="/" && !!document.querySelector("aside nav") && document.body.innerText.includes("Welcome back,")');await sleep(700);results.push(summary(phase,start));
    } else {
      phase='dashboard-existing-session';await send('Page.navigate',{url:base+'/'});await until('location.pathname==="/" && !!document.querySelector("aside nav") && document.body.innerText.includes("Welcome back,")');await sleep(700);results.push(summary(phase,start));
    }
    const links=await js('Array.from(document.querySelectorAll("aside a[href]")).map(a=>({href:a.getAttribute("href"),text:a.innerText.trim()}))');
    for(const route of ['/modules/students','/modules/academics','/modules/attendance','/modules/timetable','/modules/examinations','/modules/finance']) {
      phase=route;start=Date.now();
      const href=await js(`!!document.querySelector('aside a[href="${route}"]')`);
      if(!href){results.push({phase,skipped:'No sidebar link'});continue}
      await js(`document.querySelector('aside a[href="${route}"]').click()`);await until(`location.pathname===${JSON.stringify(route)} && !!document.querySelector('main')`);await sleep(1200);results.push(summary(phase,start));
    }
    phase='refresh';start=Date.now();await send('Page.reload');await until('document.readyState==="complete" && !!document.querySelector("aside nav")');await sleep(700);results.push(summary(phase,start));
    console.log(JSON.stringify({links,results},null,2));
  } finally {
    ws.close();
    if (contextId) {await contextSocket.command('Target.disposeBrowserContext',{browserContextId:contextId});contextSocket.close();}
    else await fetch(endpoint+'/json/close/'+target.id).catch(()=>{});
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
