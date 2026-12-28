import {expect,it} from 'vitest';
import type {FrameCapture,Row} from '../src/domain/message/model';
import {apply,parseBook} from '../src/product/model';
import {journeyMatch} from '../src/product/savedJourney';

const hash=(n:number)=>n.toString(16).padStart(64,'0');
const row=(index:number,id:number):Row=>({index,idHash:hash(id),normalized:true,special:false,
  textHash:null,textLength:0,activeSlide:false,slideCount:0});
const preview=(rows:Row[]):FrameCapture=>({rows,visible:true,screen:'preview',rooms:[],collectedAt:0,contextHash:null,warnings:[]});
const stored=Array.from({length:14},(_,i)=>({i,h:hash(i+100)}));
const book=apply(parseBook(undefined),{kind:'root',name:'모음',title:'목적지',marks:stored});
const target=book.plots[0].nodes[0].id;

it('새 부분 일치는 캡처 전체를 재검증할 수 있을 때만 승인하고, 24행 밖의 타 소유자도 검사한다',()=>{
  // 중간 특수 행 때문에 공통 행들의 오프셋은 일정하지 않다. 뒤에 이어진 새 ID는 식별 근거가 아니다.
  const rows=Array.from({length:27},(_,i)=>i===3?{...row(i,999),special:true,normalized:false,idHash:null}:
    row(i,i<3?106+i:i<=8?105+i:500+i));
  const narrow=journeyMatch(book,target,preview(rows.slice(0,25)),false,true);
  expect(narrow.id).toBe(target);
  expect(narrow.subset).toMatchObject({common:8,fullCount:24,requireExact:true,facts:{uniformOffset:false,evidenceReason:'ordered-extension'}});
  const wide=journeyMatch(book,target,preview(rows),false,true);
  expect(wide.id).toBeNull();
  expect(wide.subset).toMatchObject({common:8,fullCount:26,accepted:false,facts:{commonOrdered:true,evidenceReason:'incomplete-reread-window'}});
  const other=apply(book,{kind:'root',name:'다른 모음',title:'별개 이야기',marks:[800,801,802].map((v,i)=>({i,h:hash(v)}))});
  const clash=journeyMatch(other,target,preview([row(0,800),...rows.map(r=>({...r,index:r.index+1}))]),false,true);
  expect(clash.id).toBeNull();
  expect(clash.subset?.facts).toMatchObject({foreignCollision:true,otherCommonIds:1,evidenceReason:'foreign-owner'});
});

it('목적지 공통 ID가 없을 때도 ID·위치 중복은 다른 일반/짧은 판정으로 넘어가지 않는다',()=>{
  for(const [rows,reason] of [[[row(0,70),row(1,70),row(2,72)],'duplicate-id'],
    [[row(0,70),row(0,71),row(2,72)],'position-conflict']] as const){
    const result=journeyMatch(book,target,preview([...rows]),true,true);
    expect(result).toMatchObject({id:null,ambiguous:true,subset:{common:0,accepted:false,facts:{commonOrdered:null,inversions:null,evidenceReason:reason}}});
  }
});
