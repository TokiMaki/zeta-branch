import {afterEach,expect,it,vi} from 'vitest';

afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});
async function syntheticBackground() {
  const top={frameId:0,documentId:'top',url:'https://zeta-ai.io/',parentFrameId:-1};
  const child={frameId:2,documentId:'child',url:'https://frame.pingpong.ai/',parentFrameId:0};
  let actual='child',boundToken='',midCapture=()=>{};
  const capture={screen:'chat',collectedAt:101,rows:[],rooms:[],visible:true,contextHash:null,warnings:[]};
  type Message={kind:string;protocol:string;windowId:number;force?:boolean;expectedTabId?:number};
  type Listener=(m:Message,s:{id:string;url:string},r:(v:{ok:boolean;value?:{capture:unknown;manualCollectedAt?:number;selectedFrameId:number|null}})=>void)=>boolean;
  let handler!:Listener;
  const sent=vi.fn(async(_id:number,m:{kind:string;force?:boolean;tokens?:string[]},target:{documentId?:string})=>{
    let value:unknown;
    switch(m.kind){
      case 'hello':value={top:true};break;
      case 'arm':boundToken=m.tokens![0];value=true;break;
      case 'bound':value={hits:[boundToken],unbound:false};break;
      case 'meta':value={screen:target.documentId==='top'?'main':'chat',visible:true};break;
      case 'capture':midCapture();value={session:'s',capture,forced:m.force===true,stats:{},events:[]};break;
      default:value=true;
    }
    return {ok:true,value};
  });
  vi.stubGlobal('chrome',{tabs:{query:async()=>[{id:1}],sendMessage:sent,onActivated:{addListener:vi.fn()},onRemoved:{addListener:vi.fn()}},
    windows:{get:async()=>({focused:true}),onFocusChanged:{addListener:vi.fn()}},runtime:{id:'extension',getURL:()=> 'chrome-extension://extension/',onMessage:{addListener:(f:Listener)=>{handler=f;}}},
    storage:{session:{get:async()=>({'zeta.observe.1':true})},local:{setAccessLevel:vi.fn()}},sidePanel:{setPanelBehavior:vi.fn()},
    webNavigation:{onCommitted:{addListener:vi.fn()},getAllFrames:async()=>[top,child],getFrame:async({frameId}:{frameId:number})=>frameId===0?top:{...child,documentId:actual}}});
  await import('../src/entrypoints/background/index');
  const query=(force:boolean)=>new Promise<{ok:boolean;value?:{capture:unknown;manualCollectedAt?:number;selectedFrameId:number|null}}>(resolve=>{
    handler({kind:'query',windowId:1,expectedTabId:1,protocol:'zeta-branch-panel-1',force},
      {id:'extension',url:'chrome-extension://extension/sidepanel.html'},resolve);
  });
  return {sent,query,switchDuringCapture:()=>{midCapture=()=>{actual='replaced';};}};
}
it('패널 요청이 선택 문서의 강제 수집에 도달하고 다시 확인한 자료의 실제 시각만 반환한다',async()=>{
  const rt=await syntheticBackground();
  expect((await rt.query(false)).value?.manualCollectedAt).toBeNull();
  expect((await rt.query(true)).value).toMatchObject({manualCollectedAt:101,selectedFrameId:2});
  const captures=rt.sent.mock.calls.filter(([,m])=>m.kind==='capture');
  expect(captures.map(([,m,t])=>[m.force,t.documentId])).toEqual([[true,'child'],[true,'child']]);
});
it('수집 도중 같은 frameId의 문서가 바뀌면 이전 응답과 강제 성공 표시를 버린다',async()=>{
  const rt=await syntheticBackground();rt.switchDuringCapture();
  const result=await rt.query(true);expect(result.ok).toBe(true);
  expect(result.value).toMatchObject({capture:null,selectedFrameId:null,manualCollectedAt:null});
});
