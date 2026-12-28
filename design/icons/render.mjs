// Render the locally authored SVGs with isolated, installed Chrome Canvas.
// No external resources; output only new approved icon/QA paths.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, copyFileSync, constants } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const design=join(root,'design','icons'), candidates=join(design,'candidates'), qa=join(root,'coverage','phase291-icons');
const slugs=['story-branch','selected-path','z-branch'], mode=process.argv[2]??'candidates';
if(mode!=='candidates'&&!slugs.includes(mode))throw Error('Unknown icon mode');
const chromeCandidates=[process.env.CHROME_PATH,'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe','C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean);
const chrome=chromeCandidates.find(existsSync);
if(!chrome)throw Error('Installed Chrome could not be located');
mkdirSync(qa,{recursive:true});
const work=mkdtempSync(join(qa,'render-'));
const specs=[];
for(const slug of mode==='candidates'?slugs:[mode])for(const size of mode==='candidates'?[16,32,48,128]:[16,32,48,128,512,1024]){
 const svg=join(candidates,slug+(size===16?'-16':'')+'.svg');
 const out=mode==='candidates'?join(candidates,slug+'-'+size+'.png'):size<=128?join(root,'public','icons','icon'+size+'.png'):join(design,'zeta-branch-'+size+'.png');
 specs.push({slug,size,svg:readFileSync(svg).toString('base64'),out});
}
if(specs.some(s=>existsSync(s.out)))throw Error('Target output already exists; refusing overwrite');
const html=join(work,'render.html');
const page='<!doctype html><meta charset="utf-8"><pre id="out">pending</pre><script>const specs='+JSON.stringify(specs.map(({slug,size,svg})=>({slug,size,svg})))+'; (async()=>{try{const result=[];for(const s of specs){const im=new Image();im.src="data:image/svg+xml;base64,"+s.svg;await im.decode();const c=document.createElement("canvas");c.width=c.height=s.size;c.getContext("2d").drawImage(im,0,0,s.size,s.size);result.push({slug:s.slug,size:s.size,png:c.toDataURL("image/png").split(",")[1]});}document.getElementById("out").textContent=JSON.stringify(result);}catch(e){document.getElementById("out").textContent=JSON.stringify({error:String(e)});}})();</script>';
writeFileSync(html,page,{flag:'wx'});
const run=spawnSync(chrome,['--headless','--disable-gpu','--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND','--user-data-dir='+join(work,'profile'),'--virtual-time-budget=5000','--dump-dom',pathToFileURL(html).href],{encoding:'utf8',timeout:60000,maxBuffer:32*1024*1024,windowsHide:true});
if(run.status!==0||run.error)throw Error('Chrome failed: '+(run.error??run.stderr));
const match=run.stdout.match(/<pre id="out">([\s\S]*?)<\/pre>/);
if(!match)throw Error('Canvas output missing');
const result=JSON.parse(match[1]);
if(!Array.isArray(result)||result.length!==specs.length)throw Error('Canvas output incomplete');
const buffers=result.map((v,i)=>{const s=specs[i],p=Buffer.from(v.png,'base64');if(v.slug!==s.slug||v.size!==s.size||p.readUInt32BE(16)!==s.size||p.readUInt32BE(20)!==s.size)throw Error('Invalid PNG dimensions');return p;});
if(mode!=='candidates')mkdirSync(join(root,'public','icons'),{recursive:true});
for(let i=0;i<specs.length;i++)writeFileSync(specs[i].out,buffers[i],{flag:'wx'});
if(mode!=='candidates'){
 copyFileSync(join(candidates,mode+'.svg'),join(design,'zeta-branch.svg'),constants.COPYFILE_EXCL);
 copyFileSync(join(candidates,mode+'-16.svg'),join(design,'zeta-branch-16.svg'),constants.COPYFILE_EXCL);
}
console.log(JSON.stringify({mode,rendered:specs.map(s=>({out:s.out,size:s.size})),chrome},null,2));
