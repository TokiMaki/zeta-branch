// 임시 전용 프로필과 로컬 파이프만 사용한다. 실제 계정이나 제타 서비스는 열지 않는다.
import {build} from 'esbuild';
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const out=resolve('coverage','phase295-chrome');mkdirSync(out,{recursive:true});
const capture=mkdtempSync(join(out,'offline-'));
const compiled=await build({entryPoints:['tests/fixtures/measuredList295.chrome.ts'],write:false,bundle:true,format:'iife',globalName:'offlineList',platform:'browser'});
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
 const evalLocal=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:800,height:960,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:pathToFileURL(resolve('tests/fixtures/measuredList295.chrome.html')).href});
 for(let i=0;i<50&&!await evalLocal("document.readyState==='complete'&&!!document.querySelector('[data-testid]')");i++)await sleep(25);
 await evalLocal(compiled.outputFiles[0].text);for(const mode of ['priority','boundary','sequential','append'])console.log(JSON.stringify({chrome:ver.product,...await evalLocal('offlineList.run('+JSON.stringify(mode)+')')}));
 for(const mode of ['즉시','직전','직후','재생성','연속추가','복귀','경쟁','취소','가림','위치복구','무진행','새제목'])console.log(JSON.stringify({chrome:ver.product,...await evalLocal('offlineList.runRace('+JSON.stringify(mode)+')')}));
}finally{await call('Browser.close').catch(()=>cp.kill());}
