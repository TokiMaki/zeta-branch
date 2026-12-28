import {describe,expect,it} from 'vitest';
import {loadingStalled,safePickerTrace,type Run} from '../src/product/savedJourney';
import type {PickerDiagnostics} from '../src/zeta/savedPicker';

const base:PickerDiagnostics={loaded:30,visible:13,visited:0,cursor:27,titleMatches:1,scrolls:1,
  candidateScroll:'candidate',scrollTop:500.25,scrollHeight:2028,clientHeight:867,remaining:660.75,
  busy:true,previousRows:30,currentRows:30,appended:false,rebuilt:false,retained:null,reason:'list-loading'};

describe('저장 대화 탐색 요청의 비식별 진단과 로딩 유휴 판정',()=>{
  it('화면 밖 목적지 순번과 실제 방문을 구분하고, 임의 문구·해시·URL은 진단에 남기지 않는다',()=>{
    const raw={...base,title:'표본 비공개 제목',hash:'임의 해시',url:'https://invalid.example/room'};
    expect(safePickerTrace(raw)).toEqual(base);
    expect(safePickerTrace({...raw,reason:raw.title,candidateScroll:raw.url})).toEqual({...base,reason:'unclassified',candidateScroll:'unknown'});
    expect(safePickerTrace({...raw,visited:2.5})).toBeUndefined();
    expect(safePickerTrace({...raw,scrollTop:Infinity})).toBeUndefined();
  });
  it('탐색의 총 경과 시간이 아니라 변화 없는 활성 로딩 상태만 중단 사유로 삼는다',()=>{
    const r:Pick<Run,'listTrace'|'loadingIdle'>={listTrace:{...base}};
    expect(loadingStalled(r,0)).toBe(false);
    expect(loadingStalled(r,29000)).toBe(false);
    r.listTrace={...base,scrollHeight:2097,loaded:31,currentRows:31,appended:true};
    expect(loadingStalled(r,35000)).toBe(false);
    expect(loadingStalled(r,64999)).toBe(false);
    expect(loadingStalled(r,65000)).toBe(true);
    r.listTrace={...r.listTrace,busy:false};expect(loadingStalled(r,66000)).toBe(false);
    expect(r.loadingIdle).toBeUndefined();
    r.listTrace={...base};expect(loadingStalled(r,200000)).toBe(false);
  });
});
