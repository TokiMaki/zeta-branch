// 관찰된 label/input 묶음의 부속물인지 판정할 뿐 버튼의 동작을 추측하거나 대상을 반환하지 않는다.
const svgNS='http://www.w3.org/2000/svg';
const xmlnsNS='http://www.w3.org/2000/xmlns/';
const sentryButton=['data-sentry-component','data-sentry-source-file'];
const sentryInput=[...sentryButton,'data-sentry-element'];
// 관찰된 메타데이터의 값은 읽거나 식별에 쓰지 않는다. 그 외 속성은 네임스페이스와 이름을 모두 검사한다.
function onlyAttrs(e:Element,allowed:readonly string[],svgRoot=false){
  let declarationSeen=false;
  return [...e.attributes].every(a=>{
    if(svgRoot&&a.name==='xmlns'){
      if(declarationSeen||a.localName!=='xmlns'||a.prefix!==null||a.namespaceURI!==null&&a.namespaceURI!==xmlnsNS||a.value!==svgNS)return false;
      declarationSeen=true;return true;
    }
    return a.namespaceURI===null&&allowed.includes(a.name);
  });
}
// 색·선 속성은 관찰된 상수만 받는다. 참조값 등의 일반 SVG 표현식을 받아들이지 않는다.
const optionalEquals=(e:Element,name:string,wanted:string)=>!e.hasAttribute(name)||e.getAttribute(name)===wanted;
const quietNodes=(e:Element)=>[...e.childNodes].every(n=>n.nodeType===1||n.nodeType===3&&!n.textContent?.trim());

export function observedTitleAddon(box:Element,input:Element|undefined,extra:Element):boolean{
  if(!(input instanceof HTMLInputElement)||!(extra instanceof HTMLButtonElement)||!box.isConnected||
    !box.contains(input)||!box.contains(extra)||input.type!=='text'||input.form||extra.form)return false;
  const label=input.parentElement;
  if(!(label instanceof HTMLLabelElement)||label===box||extra.parentElement!==label||label.children.length!==2||
    label.firstElementChild!==input||label.lastElementChild!==extra||!quietNodes(label))return false;
  // DOM 객체 결속을 매번 다시 검사한다. 특정 ID 문자열이나 이전 입력값을 식별 정보로 사용하지 않는다.
  if(!onlyAttrs(label,['for','class',...sentryInput])||!input.id||/\s/.test(input.id)||label.htmlFor!==input.id||label.control!==input||
    input.labels?.length!==1||input.labels[0]!==label||[...box.ownerDocument.querySelectorAll('[id]')].filter(e=>e.id===input.id).length!==1)return false;
  if(!onlyAttrs(input,['id','class','type','autocomplete','placeholder','maxlength','value',...sentryInput])||
    input.getAttribute('autocomplete')!=='off'||input.placeholder!=='제목을 입력해 주세요'||input.getAttribute('maxlength')!=='30'||
    input.hasAttribute('type')&&input.getAttribute('type')!=='text')return false;
  // 이름/역할/폼 대상/탭 순서가 추가된 버튼을 이 좁은 경로로 인정하지 않는다.
  if(!onlyAttrs(extra,['class','type',...sentryButton])||extra.hasAttribute('type')&&extra.type!=='button'||extra.children.length!==1||!quietNodes(extra))return false;
  for(let e=label.parentElement;e&&e!==box;e=e.parentElement)
    if(!e.matches('div,span')||!onlyAttrs(e,e.localName==='div'?['class','bis_skin_checked']:['class']))return false;
  const svg=extra.firstElementChild!,path=svg.firstElementChild;
  return svg.namespaceURI===svgNS&&svg.localName==='svg'&&onlyAttrs(svg,['viewBox','class','fill'],true)&&optionalEquals(svg,'fill','none')&&svg.getAttribute('viewBox')==='0 0 16 16'&&
    quietNodes(svg)&&svg.children.length===1&&!!path&&path.namespaceURI===svgNS&&path.localName==='path'&&
    onlyAttrs(path,['d','class','stroke','stroke-linecap','stroke-linejoin','stroke-width'])&&
    optionalEquals(path,'stroke','currentColor')&&optionalEquals(path,'stroke-linecap','round')&&
    optionalEquals(path,'stroke-linejoin','round')&&optionalEquals(path,'stroke-width','1.3')&&!!path.getAttribute('d')?.trim()&&path.childNodes.length===0;
}
