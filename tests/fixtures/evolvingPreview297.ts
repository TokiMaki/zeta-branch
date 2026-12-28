// 실제 미리보기 행 배치가 아니라, 같은 비식별 진단을 만들 수 있는 서로 다른 합성 가설이다.
export const evolutionModes=['tail','head','gap','replacement','inversion','outside-owner','scene-owner','duplicate','reread','landing-bound','landing-wrong','landing-changed'] as const;
export function registration(mode:string){
  return Array.from({length:14},(_,j)=>({index:mode==='gap'&&j>=8?j+1:j,token:100+j}));
}
export function previewRows(mode:string){
  if(mode==='head')return [700,701,702,100,101,102,103,104,105,106,107];
  if(mode==='gap')return [106,107,700,108,109,110,111,112,113,701,702];
  if(mode==='replacement')return [105,106,107,700,109,110,111,112,113,701,702];
  const rows:(number|null)[]=[106,107,108,109,null,110,111,112,113,700,701,702];
  if(mode==='inversion')[rows[2],rows[3]]=[rows[3],rows[2]];
  if(mode==='duplicate')rows[8]=rows[7];
  return rows;
}
