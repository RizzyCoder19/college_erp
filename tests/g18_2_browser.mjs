import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';

const root = fs.realpathSync(process.env.G182_BROWSER_ROOT || '');
assert.equal(path.dirname(root), fs.realpathSync(os.tmpdir()));
assert.match(path.basename(root), /^campusos-g63-[a-f0-9]{32}$/);
const base = 'http://127.0.0.2:3000';
const out = path.join(root, 'screenshots');
fs.mkdirSync(out, { recursive: true });
const profile=fs.mkdtempSync(path.join(root,'chrome-session-'));
const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'
], { stdio: 'ignore' });
const activePort=path.join(profile,'DevToolsActivePort');
for(let i=0;i<60 && !fs.existsSync(activePort);i++) await new Promise(r=>setTimeout(r,1000));
const [port]=fs.readFileSync(activePort,'utf8').split(/\r?\n/);
const pages=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
let seq=0, session;
const pending = new Map();
socket.onmessage=event=>{
    const msg=JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) { const {resolve,reject,timer}=pending.get(msg.id); clearTimeout(timer); pending.delete(msg.id); msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result); }
};
function send(method,params={},sid=session) {
  const id=++seq;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`CDP timeout ${method}`));},60000);
    pending.set(id,{resolve,reject,timer});
    socket.send(JSON.stringify({id,method,params,...(sid?{sessionId:sid}:{})}));
  });
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function evaluate(expression) {
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails) throw new Error('Browser evaluation failed');
  return r.result.value;
}
async function waitFor(test, label) {
  for(let i=0;i<90;i++){try {if(await test())return;}catch{} await sleep(1000);}
  throw new Error('Timed out '+label);
}
async function navigate(route) {
  await send('Page.navigate',{url:base+route});
  await waitFor(()=>evaluate(`document.readyState === 'complete' && document.body.innerText.length > 80`),route);
  await sleep(2500);
}
async function capture(name) {
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(shot.data,'base64'));
  const state=await evaluate(`({url:location.pathname,title:document.title,text:document.body.innerText.slice(0,400),width:innerWidth,height:innerHeight})`);
  console.log(JSON.stringify({name,...state}));
}
try {
  await send('Runtime.runIfWaitingForDebugger');
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await navigate('/login');
  console.log('FORM '+JSON.stringify(await evaluate(`Array.from(document.querySelectorAll('input,button')).map(x=>({tag:x.tagName,type:x.type,placeholder:x.placeholder,text:x.innerText}))`)));
  await capture('login');
  const identities=[['admin',['/','/modules/students','/modules/academics','/modules/faculty','/modules/finance','/modules/reports','/modules/notices','/modules/settings']],
    ['hod',['/','/modules/students','/modules/attendance','/modules/timetable','/modules/examinations','/modules/finance','/modules/reports']],
    ['faculty',['/portal/faculty']],['student',['/portal/student']]];
  for(const [role,routes] of identities) {
    await navigate('/login');
    await waitFor(()=>evaluate(`!!document.querySelector('input[type=email]')`),'login form');
    await evaluate(`(()=>{const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; for(const [sel,v] of [['input[type=email]',${JSON.stringify(role+'@example.test')}],['input[type=password]','FixtureOnly123']]){const el=document.querySelector(sel);set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}document.querySelector('#login-submit-button').click();})()`);
    await waitFor(()=>evaluate(`location.pathname !== '/login' && document.body.innerText.length > 150`),role+' login');
    await sleep(4000);
    for(const route of routes) { await navigate(route); await capture(role+'-'+(route.replace(/^\//,'').replaceAll('/','-')||'dashboard')); }
    await evaluate(`fetch('/login').then(()=>true)`);
    // Sign out through the existing UI when possible; clear only this disposable browser's cookies.
    await send('Network.clearBrowserCookies');
  }
} finally { socket.close(); chrome.kill(); }
