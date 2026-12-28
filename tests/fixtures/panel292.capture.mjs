// Local synthetic Product QA. CDP travels over inherited pipes, not a TCP listener.
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const mode=process.argv[2];if(!['before','after'].includes(mode))throw Error('Expected before/after');
const out=resolve('coverage','phase292-ui',mode),bundle=join(out,'panel.js'),css=join(out,'panel.css');
if(!existsSync(bundle)||!existsSync(css))throw Error('Bundle the offline fixture first');
const capture=mkdtempSync(join(out,'capture-')),html=join(out,'fixture.html');
if(!existsSync(html))writeFileSync(html,'<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\' file:; style-src \'self\' file: \'unsafe-inline\'; img-src data:; connect-src \'none\'"><link rel="stylesheet" href="panel.css"><div id="root"></div><script src="panel.js"></script></html>',{flag:'wx'});
const chrome=['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe','C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find(existsSync);
if(!chrome)throw Error('No installed Chrome');
const cp=spawn(chrome,['--headless','--disable-gpu','--disable-background-networking','--disable-sync','--disable-extensions','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND','--remote-debugging-pipe','--user-data-dir='+join(capture,'profile'),'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
let id=0,partial='';const jobs=new Map();
cp.stdio[4].setEncoding('utf8');cp.stdio[4].on('data',part=>{partial+=part;let k;while((k=partial.indexOf('\0'))>=0){const s=partial.slice(0,k);partial=partial.slice(k+1);if(!s)continue;let o=JSON.parse(s);if(jobs.has(o.id)){const j=jobs.get(o.id);jobs.delete(o.id);clearTimeout(j.timer);o.error?j.reject(Error(o.error.message)):j.accept(o.result);}}});
function call(method,params={},sessionId){return new Promise((accept,reject)=>{const n=++id,timer=setTimeout(()=>{jobs.delete(n);reject(Error('Chrome pipe timeout: '+method));},15000);jobs.set(n,{accept,reject,timer});cp.stdio[3].write(JSON.stringify({id:n,method,params,sessionId})+'\0');});}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 const ver=await call('Browser.getVersion'),{targetId}=await call('Target.createTarget',{url:'about:blank'}),{sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
 const send=(m,p)=>call(m,p,sessionId);
 const run=async f=>{const v=await send('Runtime.evaluate',{expression:'('+f.toString()+')()',returnByValue:true,awaitPromise:true});if(v.exceptionDetails)throw Error(v.exceptionDetails.exception?.description??v.exceptionDetails.text);return v.result.value;};
 await send('Page.enable');const metrics=[];
 for(const [w,h] of [[320,720],[400,900],[500,1080]])for(const state of ['origin','normal','complex','current','other','edit','settings','next']){
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,screenWidth:w,screenHeight:h,deviceScaleFactor:1,mobile:false});
  const scene=state==='origin'?'origin':state==='complex'?'complex':'current';
  await send('Page.navigate',{url:pathToFileURL(html).href+'?screen='+scene+'&width='+w+'&qa='+state});
  let ready=false;for(let i=0;i<40;i++){await sleep(70);ready=await run(()=>document.body?.dataset.qa&&document.querySelector('.tree .node')?true:false);if(ready)break;}if(!ready)throw Error('No rendered tree: '+state);
  if(state==='other'||state==='edit')await run(()=>{const n=document.querySelector('.node[aria-label="보내지 않은 편지"]');if(!n)throw Error('other synthetic node missing');n.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  await sleep(50);
  if(state==='edit')await run(()=>{const e=[...document.querySelectorAll('button')].find(b=>/^(이름 및 메모 편집|편집)$/.test(b.textContent.trim())||/이름 및 메모 편집/.test(b.ariaLabel??''));if(!e)throw Error('edit button missing');e.click();});
  if(state==='settings')await run(()=>{const e=[...document.querySelectorAll('button,summary')].find(b=>b.ariaLabel?.includes('설정')||b.textContent.trim()==='설정');if(!e)throw Error('settings trigger missing');e.click();});
  if(state==='next')await run(()=>{const e=[...document.querySelectorAll('summary,button')].find(b=>b.textContent.trim().startsWith('다음 분기 이름'));if(!e)throw Error('name trigger missing');e.click();});
  await sleep(140);
  const m=await run(()=>{
   const tree=document.querySelector('.tree'),svg=tree.querySelector('svg'),rr=e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),r:Math.round(r.right),b:Math.round(r.bottom)};},vis=e=>e.getClientRects().length&&e.checkVisibility()&&rr(e).w>0&&rr(e).h>0,btns=[...document.querySelectorAll('button,input:not([type=hidden]),summary,select')].filter(vis),bounds=rr(svg),cards=[...tree.querySelectorAll('.node')].map(rr),left=Math.min(...cards.map(r=>r.x)),right=Math.max(...cards.map(r=>r.r));
   const overlap=[];for(let a=0;a<btns.length;a++)for(let b=a+1;b<btns.length;b++){let a1=btns[a],b1=btns[b];if(a1.contains(b1)||b1.contains(a1))continue;let p=rr(a1),q=rr(b1);if(Math.min(p.r,q.r)-Math.max(p.x,q.x)>2&&Math.min(p.b,q.b)-Math.max(p.y,q.y)>2)overlap.push([a1.textContent.trim().slice(0,15),b1.textContent.trim().slice(0,15)]);}
   return {width:innerWidth,height:innerHeight,nodes:cards.length,selected:tree.querySelector('.node[aria-pressed=true]')?.getAttribute('aria-label'),tree:rr(tree),svg:bounds,share:+(100*rr(tree).h/innerHeight).toFixed(1),svgShare:+(100*bounds.h/innerHeight).toFixed(1),contentH:document.scrollingElement.scrollHeight,overflow:document.scrollingElement.scrollWidth>innerWidth,clipped:btns.filter(e=>rr(e).x<0||rr(e).r>innerWidth).map(e=>e.textContent.trim().slice(0,20)),overlap,visibleNodes:cards.filter(r=>r.r>bounds.x&&r.x<bounds.r&&r.b>bounds.y&&r.y<bounds.b).length,camera:svg.querySelector('g')?.getAttribute('transform'),cardWidth:cards[0]?.w,move:btns.some(e=>e.textContent.trim()==='이 대화로 이동'),edit:!!document.querySelector('[aria-label="등록 및 편집"]'),settings:btns.some(b=>b.type==='checkbox'&&b.closest('label')?.textContent.includes('분기 이름과 제타 저장 제목 자동 동기화')),next:btns.some(b=>b.tagName==='INPUT'&&b.closest('label')?.textContent.includes('다음 분기 이름'))};
  });
  m.state=state;
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true}),buffer=Buffer.from(shot.data,'base64');
  if(buffer.readUInt32BE(16)!==w||buffer.readUInt32BE(20)!==h)throw Error('Screenshot dimension mismatch');
  m.file=w+'-'+state+'.png';writeFileSync(join(capture,m.file),buffer,{flag:'wx'});metrics.push(m);
  console.log(w,state,m.nodes,m.share,m.clipped.length,m.overlap.length,m.edit,m.settings,m.next);
 }
 writeFileSync(join(capture,'metrics.json'),JSON.stringify({browser:ver.product,mode,metrics},null,2),{flag:'wx'});console.log('CAPTURE '+capture);
 if(mode==='after'){
  await send('Page.navigate',{url:pathToFileURL(html).href+'?screen=current&width=500&qa=interaction'});await sleep(950);
  const mouse=await run(async()=>{
   const s=document.querySelector('.tree svg'),g=s?.querySelector('g');if(!g)throw Error('Camera missing');
   const cam=()=>Array.from(g.getAttribute('transform').matchAll(/-?[\d.]+(?:e[-+]?\d+)?/gi),m=>Number(m[0])),r=s.getBoundingClientRect(),x=Math.floor(r.left+r.width*.36)-r.left,y=Math.floor(r.top+r.height*.47)-r.top;
   const fire=ctrl=>{const e=new WheelEvent('wheel',{ctrlKey:ctrl,deltaY:-70,clientX:r.x+x,clientY:r.y+y,cancelable:true,bubbles:true});s.dispatchEvent(e);return e.defaultPrevented;};const old=cam(),plain=fire(false);await new Promise(r=>setTimeout(r,30));const ordinary=cam();const ctrl=fire(true);await new Promise(r=>setTimeout(r,30));const zoom=cam();const check=(a,b)=>Math.abs(a-b)<.1;
   return {ordinaryWheelNotCaptured:!plain&&ordinary.every((v,i)=>check(v,old[i])),ctrlWheelZoomsAtCursor:ctrl&&zoom[2]>ordinary[2]&&check((x-ordinary[0])/ordinary[2],(x-zoom[0])/zoom[2])&&check((y-ordinary[1])/ordinary[2],(y-zoom[1])/zoom[2]),zoom: g.getAttribute('transform')};
  });
  await send('Emulation.setDeviceMetricsOverride',{width:400,height:900,screenWidth:400,screenHeight:900,deviceScaleFactor:1,mobile:false});await sleep(140);
  mouse.touchedCameraSurvivesResize=mouse.zoom===await run(()=>document.querySelector('.tree svg g').getAttribute('transform'));
  writeFileSync(join(capture,'interaction.json'),JSON.stringify(mouse,null,2),{flag:'wx'});
  const base=resolve('coverage/phase292-ui/before'),old=readdirSync(base).filter(n=>n.startsWith('capture-')&&existsSync(join(base,n,'metrics.json')));if(old.length!==1)throw Error('Expected exactly one complete before capture; no arbitrary baseline selection');
  const bdir=join(base,old[0]),before=JSON.parse(readFileSync(join(bdir,'metrics.json'),'utf8')).metrics,cls='other',w=400,h=900;
  const bm=before.find(x=>x.width===w&&x.state===cls),am=metrics.find(x=>x.width===w&&x.state===cls);
  const img=(folder,m)=>'data:image/png;base64,'+readFileSync(join(folder,m.file)).toString('base64');
  await send('Emulation.setDeviceMetricsOverride',{width:896,height:1100,screenWidth:896,screenHeight:1100,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'about:blank'});const {frameTree}=await send('Page.getFrameTree');
  const slot=(label,folder,m)=>'<section><p>'+label+'<b>'+m.tree.h+' px · '+m.share+'%</b></p><img width="400" height="900" src="'+img(folder,m)+'"></section>';
  await send('Page.setDocumentContent',{frameId:frameTree.frame.id,html:'<!doctype html><html lang="ko"><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{overflow:hidden}body{font:16px "Malgun Gothic",sans-serif;margin:0;color:#f4eafa;background:#211a2b;padding:24px 32px}small{color:#cfadeb;font-size:13px;letter-spacing:2px}h1{font-size:27px;margin:5px 0 12px}main{display:flex;gap:32px}section{width:400px}p{display:flex;align-items:center;justify-content:space-between;margin:4px 0 8px;color:#e6c5ff}b{font-size:13px}img{display:block;outline:1px solid #57435e}footer{color:#c1b1c8;margin-top:12px;font-size:13px}</style><small>ZETA BRANCH / UI STUDY</small><h1>이야기 분기 구조를 먼저 보여주는 스토리맵</h1><main>'+slot('변경 전',bdir,bm)+slot('변경 후',capture,am)+'</main><footer>오프라인 Chrome · 합성 이야기 5개 · 각 패널 400 × 900 px · 백분율은 도구 모음을 포함한 트리 높이 / 화면 높이</footer></html>'});
  await run(()=>Promise.all([...document.images].map(im=>im.decode())).then(()=>true));const s=await send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
  writeFileSync(join(capture,'before-after.png'),Buffer.from(s.data,'base64'),{flag:'wx'});
 }
}finally{await call('Browser.close').catch(()=>cp.kill());}
