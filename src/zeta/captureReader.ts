// 명시적 재수집은 이미 진행 중인 순회 결과를 재사용하지 않는다. 세대가 바뀌면
// 기존 호출 자체가 실패하므로 전환 이후의 결과로 이전 요청을 채우지도 않는다.
export class CaptureReader<T> {
  private epoch = 0;
  private revision = 0;
  private recent: {value:T} | null = null;
  // 요청에 의한 강제 재수집은 실제 DOM 변경이 아니다. 변경 통지가 없는 직전 입력용 표본만 별도로 유지한다.
  private inputRecent: {value:T} | null = null;
  private pending: {revision:number; result:Promise<T>} | null = null;
  constructor(private capture:()=>Promise<T>, private observing:()=>boolean, private accept:(v:T)=>void) {}
  current(){return this.observing()?this.inputRecent?.value??null:null;}
  invalidate() { this.revision++; this.recent=null; this.inputRecent=null; }
  reset() { this.epoch++; this.invalidate(); this.pending=null; }
  async read(force=false):Promise<T> {
    const epoch=this.epoch;
    if(force){this.revision++;this.recent=null;}
    for(let attempt=0; attempt<4 && epoch===this.epoch; attempt++) {
      if(this.recent && this.observing()) return this.recent.value;
      let task=this.pending;
      if(!task) {
        const revision=this.revision;
        const result=this.capture().then(value=>{
          if(epoch===this.epoch && revision===this.revision && this.observing()) {
            this.accept(value); this.recent={value};this.inputRecent={value};
          }
          return value;
        }).finally(()=>{if(this.pending?.result===result)this.pending=null;});
        this.pending=task={revision,result};
      }
      // 이미 무효화된 요청은 끝나기만 기다린다. 실패도 새 조회를 막지 않는다.
      if(task.revision!==this.revision) { await task.result.catch(()=>{}); continue; }
      const value=await task.result;
      if(epoch===this.epoch && task.revision===this.revision) return value;
    }
    throw Error('수집 중 관찰 범위가 바뀌었습니다.');
  }
}
