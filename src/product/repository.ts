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

type LearnResult={status:'saved'|'busy'|'changed'|'failed';book?:Book};
// 출발 요청이 탭의 직렬 실행을 점유한 동안 패널이 같은 탭 조회를 기다릴 수 있다.
// 이미 잡힌 저장 잠금은 절대 기다리지 않는다. 읽기/수집은 호출자가 잠금 밖에서 수행한다.
export async function tryLearn(expected:number,command:()=>Promise<Extract<Op,{kind:'learn'}>>):Promise<LearnResult>{
  try{
    if(!navigator.locks)return {status:'failed'};
    return await navigator.locks.request(KEY,{ifAvailable:true},async(lock):Promise<LearnResult>=>{
      if(!lock)return {status:'busy'};
      const previous=await readBook();
      if(previous.revision!==expected)return {status:'changed',book:previous};
      const next=apply(previous,await command());
      await chrome.storage.local.set({[KEY]:next});return {status:'saved',book:next};
    });
  }catch{return {status:'failed'};}
}
