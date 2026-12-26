import {apply,KEY,parseBook,type Op,type Book} from './model';
export async function readBook(){return parseBook((await chrome.storage.local.get(KEY))[KEY]);}
// 모든 변경 경로가 동일한 확장 origin의 Web Lock과 단일 레코드 교체를 사용한다.
export async function commit(expected:number,command:()=>Promise<Op>):Promise<Book>{
  if(!navigator.locks)throw Error('안전한 로컬 저장 잠금을 사용할 수 없습니다.');
  return navigator.locks.request(KEY,async()=>{
    const previous=await readBook();
    if(previous.revision!==expected)throw Error('다른 패널에서 변경했습니다. 최신 트리를 확인한 뒤 다시 시도하세요.');
    const next=apply(previous,await command());
    try{await chrome.storage.local.set({[KEY]:next});}catch{throw Error('로컬 저장 실패: 사용 가능한 공간과 확장 상태를 확인하세요.');}
    return next;
  });
}
