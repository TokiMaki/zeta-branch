// 검증 기준 커밋의 소스는 읽기만 한다. 현재 체크아웃·기존 캡처·사용자 저장 데이터는 바꾸지 않는다.
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {relative,dirname,resolve,sep} from 'node:path';
import {mkdirSync} from 'node:fs';
export const baseSha='d187b5092013b01ba59925458445d0492ac367c0';
export async function bundle(mode,out){
  mkdirSync(out,{recursive:true});
  await build({entryPoints:['tests/fixtures/panel294.preview.tsx'],bundle:true,jsx:'automatic',outfile:resolve(out,'panel.js'),
    plugins:mode==='before'?[{name:'read-only-baseline',setup(engine){
      engine.onLoad({filter:/[\\/]src[\\/].*\.(?:ts|tsx|css)$/},args=>{
        const name=relative(process.cwd(),args.path).split(sep).join('/');if(!name.startsWith('src/'))return;
        return {contents:execFileSync('git',['show',baseSha+':'+name],{encoding:'utf8',maxBuffer:2**22}),resolveDir:dirname(args.path),loader:name.endsWith('tsx')?'tsx':name.endsWith('css')?'css':'ts'};
      });
    }}]:[]});
}
