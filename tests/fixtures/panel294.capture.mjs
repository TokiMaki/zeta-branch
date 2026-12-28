// 합성 Product를 로컬 Chrome에서만 렌더한다. 계정/확장/네트워크와 분리된 파이프를 쓴다.
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const mode=process.argv[2];if(!['before','after'].includes(mode))throw Error('Expected before/after');
const campaign=process.argv[3]??'phase294-ui';if(!/^[a-z0-9-]+$/.test(campaign))throw Error('Invalid campaign');
const out=resolve('coverage',campaign,mode),bundle=join(out,'panel.js'),css=join(out,'panel.css');
if(process.argv[3])await (await import('./panel294.bundle.mjs')).bundle(mode,out);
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
 for(const [w,h] of [[320,720],[400,900],[500,1080]])for(const state of ['origin','two','siblings','same','tail','past','seven','mixed','mixed-fit','complex','complex-fit','long','bookmark']){
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,screenWidth:w,screenHeight:h,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:pathToFileURL(html).href+'?screen='+state.replace('-fit','')+(state.endsWith('-fit')?'&fit=1':'')});
  let ready=false;for(let i=0;i<60;i++){await sleep(50);if(await run(()=>!!document.querySelector('.tree .node'))){ready=true;break;}}if(!ready)throw Error('스토리맵 렌더 실패: '+state);
  if(state.endsWith('-fit'))await run(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='전체 맞춤').click());
  if(['bookmark','long'].includes(state))await run(()=>{const node=document.querySelectorAll('.tree .node')[1];node.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  await sleep(150);
  const m=await run(()=>{const tree=document.querySelector('.tree'),svg=tree.querySelector('svg'),rr=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};},bounds=rr(svg),nodes=[...tree.querySelectorAll('.node')],cards=nodes.map(n=>rr(n.querySelector('rect.card')??n)),visible=e=>e.getClientRects().length&&e.checkVisibility()&&rr(e).width>0,controls=[...document.querySelectorAll('button,input:not([type=hidden]),summary,select')].filter(visible);
  const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.x,b.x)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>1;
  const pairs=(items,rect,except=()=>false)=>items.flatMap((v,i)=>items.slice(i+1).filter(x=>!except(v,x)&&overlaps(rect(v),rect(x)))).length;
  return {width:innerWidth,height:innerHeight,nodes:nodes.length,visible:cards.filter(c=>c.x>=bounds.x-1&&c.right<=bounds.right+1&&c.y>=bounds.y-1&&c.bottom<=bounds.bottom+1).length,treeShare:+(100*rr(tree).height/innerHeight).toFixed(1),cardWidth:Math.round(cards[0].width),camera:svg.querySelector('g')?.getAttribute('transform'),cardOverlaps:pairs(cards,x=>x),controlOverlaps:pairs(controls,rr,(a,b)=>a.contains(b)||b.contains(a)),controlClips:controls.filter(e=>rr(e).x<-.5||rr(e).right>innerWidth+.5).length,horizontalOverflow:document.scrollingElement.scrollWidth>innerWidth,selected:nodes.find(n=>n.getAttribute('aria-pressed')==='true')?.getAttribute('aria-label'),hasMapStops:!!svg.querySelector('.story-point'),bookmarkLabel:document.body.innerText.includes('마지막 열차의 약속')};});
  if(state==='bookmark'&&mode==='after'){
   await run(()=>window.scrollTo(0,document.scrollingElement.scrollHeight));await sleep(100);
   const png=async suffix=>{const snap=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(capture,w+'-'+suffix+'.png'),Buffer.from(snap.data,'base64'),{flag:'wx'});};
   await png('bookmark-list');const found=await run(()=>{const b=document.querySelector('.story-bookmarks button');if(!b)return false;b.click();return true;});if(!found)throw Error('책갈피 선택 연결 없음');await sleep(150);await run(()=>window.scrollTo(0,document.scrollingElement.scrollHeight));await sleep(50);await png('bookmark-detail');
   await run(()=>{document.querySelectorAll('.tree .node')[1].dispatchEvent(new MouseEvent('click',{bubbles:true}));window.scrollTo(0,0);});await sleep(100);
  }
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true}),bytes=Buffer.from(shot.data,'base64');if(bytes.readUInt32BE(16)!==w||bytes.readUInt32BE(20)!==h)throw Error('크기 불일치');
  m.state=state;m.file=w+'-'+state+'.png';writeFileSync(join(capture,m.file),bytes,{flag:'wx'});metrics.push(m);
 }
 writeFileSync(join(capture,'metrics.json'),JSON.stringify({browser:ver.product,mode,metrics},null,2),{flag:'wx'});console.log('CAPTURE',capture,metrics.length);
 if(mode==='after'){
  const beforeRoot=resolve('coverage',campaign,'before'),sets=readdirSync(beforeRoot).filter(n=>n.startsWith('capture-')&&existsSync(join(beforeRoot,n,'metrics.json')));if(sets.length!==1)throw Error('완성된 변경 전 기준 한 개가 필요합니다');
  const before=join(beforeRoot,sets[0]);for(const state of ['mixed-fit','complex','complex-fit']){
   const htmlFor=(dir,label)=>'<section><h2>'+label+'</h2><img width="400" height="900" src="data:image/png;base64,'+readFileSync(join(dir,'400-'+state+'.png')).toString('base64')+'"></section>';
   await send('Emulation.setDeviceMetricsOverride',{width:880,height:1040,screenWidth:880,screenHeight:1040,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:'about:blank'});const {frameTree}=await send('Page.getFrameTree');
   await send('Page.setDocumentContent',{frameId:frameTree.frame.id,html:'<!doctype html><html lang="ko"><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:18px 24px;background:#211a2b;color:#f6edff;font:15px "Malgun Gothic",sans-serif}h1{margin:0 0 4px;font-size:23px}p{margin:0;color:#cebadc}main{display:flex;gap:32px}h2{font-size:15px;margin:10px 0 7px;color:#d7b5f6}img{display:block;outline:1px solid #54425e}</style><h1>메시지 갈림길에서 이야기 계보로</h1><p>'+({complex:'14개 이야기 · 기본 시야','complex-fit':'14개 이야기 · 전체 맞춤','mixed-fit':'8개 이야기 · 전체 맞춤'})[state]+' · 400 × 900 합성 화면 · 로컬 Chrome</p><main>'+htmlFor(before,'변경 전')+htmlFor(capture,'변경 후')+'</main></html>'});await run(()=>Promise.all([...document.images].map(i=>i.decode())).then(()=>true));const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});writeFileSync(join(capture,'compare-'+state+'.png'),Buffer.from(shot.data,'base64'),{flag:'wx'});
  }
  const names=['origin','two','siblings','same','tail','past','seven','mixed','mixed-fit','complex','complex-fit','long','bookmark'];
  for(const w of [320,400,500])for(const [i,part] of [names.slice(0,4),names.slice(4,8),names.slice(8,12),names.slice(12)].entries()){
   const h={320:720,400:900,500:1080}[w],display=200,sh=Math.round(display*h/w),cw=part.length*(display+8)+12,ch=2*sh+72;
   const row=(dir,label)=>'<div>'+part.map(state=>'<section><b>'+label+' '+state+'</b><img width="'+display+'" height="'+sh+'" src="data:image/png;base64,'+readFileSync(join(dir,w+'-'+state+'.png')).toString('base64')+'"></section>').join('')+'</div>';
   await send('Emulation.setDeviceMetricsOverride',{width:cw,height:ch,screenWidth:cw,screenHeight:ch,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:'about:blank'});const {frameTree}=await send('Page.getFrameTree');
   await send('Page.setDocumentContent',{frameId:frameTree.frame.id,html:'<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:3px;background:#27212d;color:white}div{display:flex;gap:8px}b{display:block;height:24px}img{display:block}</style>'+row(before,'전')+row(capture,'후')});await run(()=>Promise.all([...document.images].map(i=>i.decode())).then(()=>true));
   const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});writeFileSync(join(capture,'review-'+w+'-'+i+'.png'),Buffer.from(shot.data,'base64'),{flag:'wx'});
  }
 }
}finally{await call('Browser.close').catch(()=>cp.kill());}
