import {safeLayout} from '../../zeta/titleDialogLayout';
// 복사/표시가 새로운 응답 필드나 자유 문자열을 그대로 통과시키지 않도록 한다.
const vocab:Record<string,string[]>={
 screen:['unknown','actions-menu','title-dialog'],reason:['hidden-document','no-body','inspection-limit','candidate-limit','ambiguous-containers','no-local-match','no-visible-markers','competing-surface','ambiguous-or-missing-controls','disabled-control','mixed-actions','structure-observed'],
 fieldType:['text-input','textarea','editable','none-or-multiple'],surface:['semantic','container','none','multiple','dialog'],
 frameReason:['no-visible-frame','ambiguous-frame','sampled','content-unavailable','frame-changed','frame-unavailable'],
 outcome:['save-prompt-candidate','other-prompt','arrival-without-observed-prompt','transition-unconfirmed'],preservation:['unverified']};
const counts=new Set('surfaces fields edit remove cancel complete buttons save skip overwrite confirm other'.split(' '));
const flags=new Set('menu promptSeen unique disabled form native candidate promptClosedObserved destinationVerified'.split(' '));
function pick(o:unknown,keys:string){if(!o||typeof o!=='object')return null;const rec=o as Record<string,unknown>,out:Record<string,boolean|number|string>={};
 for(const k of keys.split(' ')){const v=rec[k];if(flags.has(k)&&typeof v==='boolean')out[k]=v;
  else if(counts.has(k)&&typeof v==='number'&&Number.isInteger(v)&&v>=0)out[k]=Math.min(v,3);
  else if(typeof v==='string'&&vocab[k]?.includes(v))out[k]=v;}return out;}
const title='screen reason surfaces menu promptSeen fields fieldType edit remove cancel complete unique disabled form native surface';
const shape='surface buttons save skip cancel overwrite remove confirm other fields native disabled form candidate';
export const safeTitle=(r:{top:unknown;frame:unknown;frameReason:unknown})=>{const l=safeLayout(r.top&&typeof r.top==='object'&&'layout' in r.top?r.top.layout:null);
  return {top:pick(r.top,title),frame:pick(r.frame,title),...pick(r,'frameReason'),...(l?{dialogContainer:l}:{})};};
type SafeTrace={before:ReturnType<typeof pick>;after:ReturnType<typeof pick>;destinationVerified?:boolean;preservation?:string;outcome?:string;promptClosedObserved?:boolean};
export const safeProtection=(o:unknown):SafeTrace|null=>{if(!o||typeof o!=='object')return null;const r=o as Record<string,unknown>;return {before:pick(r.before,shape),after:pick(r.after,shape),...pick(r,'outcome promptClosedObserved destinationVerified preservation')};};
