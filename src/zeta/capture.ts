import {atRow,isProof,sameRow,type Proof} from '../product/scenes';
import {compareMarks,evidence,type Mark} from '../product/identity';
import {diagnoseUnknownId, DIAGNOSTIC_ROW_LIMIT} from '../domain/message/idDiagnostics';
import { normalizeId, normalizeText, fingerprint, type FrameCapture, type Room, type Row } from '../domain/message/model';

const LIVE = '[data-index][data-key]';
const PREVIEW = '[data-index][data-message-id]';
const LIST = '[data-testid="saved-room-list-scroll"]';
const BODY = ':scope > * > button:not([aria-expanded])';

// 문서마다 새 캐시를 사용한다. 다음 관찰에 이전 화면의 가시성을 재사용하지 않는다.
function visibility() {
  const cache = new WeakMap<Element, boolean>();
  function shown(el: Element): boolean {
    const old = cache.get(el);
    if (old !== undefined) return old;
    const style = el.ownerDocument.defaultView?.getComputedStyle(el);
    const result = !el.matches('[hidden],[inert],[aria-hidden="true"]') &&
      style?.display !== 'none' && style?.visibility !== 'hidden' && style?.visibility !== 'collapse' &&
      (!el.parentElement || shown(el.parentElement));
    cache.set(el, result);
    return result;
  }
  return shown;
}

type Visible = (e: Element) => boolean;

function displayText(node: Node, shown: Visible): string {
  if (node.nodeType === 3) return node.textContent ?? '';
  if (node.nodeType !== 1) return '';
  const el = node as Element;
  if (!shown(el) || el.matches('script,style,template')) return '';
  if (el.localName === 'br') return ' ';
  const text = Array.from(el.childNodes, child => displayText(child, shown)).join('');
  return el.matches('p,div,li,section,blockquote,pre') ? ' ' + text + ' ' : text;
}

function rowContent(el: Element, shown: Visible) {
  const wrappers = Array.from(el.querySelectorAll('.swiper-wrapper')).filter(shown);
  const marked = Array.from(el.querySelectorAll('.swiper-slide-active')).filter(shown);
  if (!wrappers.length && !marked.length) {
    if (el.querySelector('.swiper-slide')) return { text: '', slideCount: 0, activeSlide: false, uncertain: true };
    return { text: normalizeText(displayText(el, shown)), slideCount: 0, activeSlide: false, uncertain: false };
  }
  const slides = wrappers.flatMap(wrapper => Array.from(wrapper.children));
  const active = marked.filter(slide => slides.includes(slide));
  // .swiper-wrapper의 직접 자식과 단 하나의 활성 표시만 검증되었다.
  const valid = wrappers.length === 1 && marked.length === 1 && active.length === 1;
  return { text: valid ? normalizeText(displayText(active[0]!, shown)) : '',
    slideCount: slides.length, activeSlide: valid, uncertain: !valid };
}

// 입력 직전 행의 로컬 증거만 확인한다. 전체 수집 캐시를 다시 읽지 않고,
 // 실제 선택한 새로하기 LI가 그 행 안에 새로 붙었을 때만 해당 제어를 제외한다.
export function inputRowWitness(el:Element){
  const parent=el.parentElement,key=el.getAttribute('data-key'),index=el.getAttribute('data-index');
  const original=new Set<Element>(el.querySelectorAll('li')),before=rowContent(el,visibility());
  if(!parent||before.uncertain||!before.text)return null;
  return (command?:Element)=>{
    if(!el.isConnected||el.parentElement!==parent||el.getAttribute('data-index')!==index||el.getAttribute('data-key')!==key||
      !visibility()(el)||Array.from(parent.children).filter(e=>e.getAttribute('data-index')===index).length!==1)return false;
    const li=command?.parentElement;
    const added=li&&li.localName==='li'&&command?.localName==='button'&&command.getAttribute('type')==='button'&&li.children.length===1&&li.firstElementChild===command&&Array.from(li.childNodes).every(n=>n===command||n.nodeType===3&&!n.textContent?.trim())&&!original.has(li)&&el.contains(li)?li:null;
    const visible=visibility(),after=rowContent(el,e=>!(added?.contains(e))&&visible(e));
    return !after.uncertain&&after.text===before.text&&after.activeSlide===before.activeSlide&&after.slideCount===before.slideCount;
  };
}

async function roomsIn(list: Element, shown: Visible, warn: Set<string>): Promise<Room[]> {
  const buttons = Array.from(list.querySelectorAll(BODY)).filter(shown);
  if (!buttons.length) warn.add('표시된 대화방 선택 버튼을 확인하지 못했습니다.');
  const rooms = await Promise.all(buttons.map(async (button, i) => {
    const spans = button.querySelectorAll(':scope > span');
    const title = spans[0] ? normalizeText(displayText(spans[0], shown)) || null : null;
    const separator = spans[1]?.querySelector(':scope > span');
    let tail = '';
    if (separator && shown(separator)) {
      for (let n = separator.nextSibling; n; n = n.nextSibling) tail += displayText(n, shown);
    }
    const preview = normalizeText(tail);
    const uniqueButton = button.parentElement &&
      Array.from(button.parentElement.querySelectorAll(':scope > button:not([aria-expanded])')).filter(shown).length === 1;
    const shapeKnown = spans.length === 2 && !!title && !!separator && !!preview && !!uniqueButton;
    if (!shapeKnown) warn.add('목록 구조 또는 미리보기 경계를 확인할 수 없는 항목이 있습니다.');
    return { index: i + 1, title, previewHash: shapeKnown ? await fingerprint(preview) : null,
      titleDuplicate: false, previewDuplicate: false,
      selectable: shapeKnown && !button.matches(':disabled,[aria-disabled="true"]') };
  }));
  const counts = (keys: (string | null)[]) => {
    const map = new Map<string, number>();
    for (const key of keys) if (key) map.set(key, (map.get(key) ?? 0) + 1);
    return map;
  };
  const titles = counts(rooms.map(r => r.title)), hashes = counts(rooms.map(r => r.previewHash));
  return rooms.map(r => ({ ...r, titleDuplicate: !!r.title && (titles.get(r.title) ?? 0) > 1,
    previewDuplicate: !!r.previewHash && (hashes.get(r.previewHash) ?? 0) > 1 }));
}

export async function captureFrame(doc: Document, loc: Pick<Location, 'origin' | 'hash'>): Promise<FrameCapture> {
  const win = doc.defaultView;
  const out: FrameCapture = { screen: 'unknown', collectedAt: Date.now(), visible: false,
    contextHash: null, rows: [], rooms: [], warnings: [] };
  const top = !!win && win === win.top;
  const main = top && loc.origin === 'https://zeta-ai.io';
  const frame = !!win && !top && loc.origin === 'https://frame.pingpong.ai';
  if (!main && !frame) { out.screen = 'not-connected'; return out; }
  const shown = visibility();
  // 교차 출처 부모의 요소는 null일 수 있다. 현재 프레임의 최종 선정은 런타임이 한다.
  let owningFrame: Element | null = null;
  try { owningFrame = win?.frameElement ?? null; } catch { /* 부모 문서에 접근하지 않는다. */ }
  out.visible = doc.visibilityState !== 'hidden' && (!owningFrame || shown(owningFrame));
  if (!out.visible) { out.warnings.push('표시되지 않는 문서입니다.'); return out; }
  const warn = new Set<string>();
  if (main) {
    const lists = Array.from(doc.querySelectorAll(LIST)).filter(shown);
    if (lists.length > 1) { out.warnings.push('여러 이어하기 목록이 동시에 표시됩니다.'); return out; }
    const list = lists[0];
    if (!list) { out.screen = doc.readyState === 'loading' ? 'loading' : 'main'; return out; }
    if (list.getAttribute('aria-busy') === 'true') { out.screen = 'loading'; return out; }
    out.rooms = await roomsIn(list, shown, warn);
    out.screen = 'saved-rooms';
  } else {
    const live = Array.from(doc.querySelectorAll(LIVE)).filter(shown);
    const preview = Array.from(doc.querySelectorAll(PREVIEW)).filter(shown);
    if (live.length && preview.length) { out.warnings.push('채팅과 미리보기 행이 동시에 표시됩니다.'); return out; }
    if(preview.some(row=>row.closest('[aria-busy="true"]'))){out.screen='loading';return out;}
    const mode = live.length ? 'chat' : 'preview';
    const els = live.length ? live : preview;
    if (!els.length) { out.screen = doc.readyState === 'loading' ? 'loading' : 'unknown'; return out; }
    // 모드가 확인된 목록의 직접 형제 중 활성 답변 구조가 있는 행만 누락 속성 진단에 포함한다.
    const parent = els[0]?.parentElement;
    if (parent) for (const sibling of parent.children) {
      if (sibling.matches('[data-index]:not([data-key]):not([data-message-id])') && shown(sibling) &&
          sibling.querySelector('.swiper-wrapper > .swiper-slide-active')) els.push(sibling);
    }
    const indexes = els.map(el => {
      const raw = el.getAttribute('data-index') ?? '';
      return /^\d+$/.test(raw) ? Number(raw) : NaN;
    });
    if (els.some(el => el.parentElement !== els[0]?.parentElement) ||
        indexes.some(i => !Number.isSafeInteger(i)) || new Set(indexes).size !== els.length) {
      out.warnings.push('하나의 메시지 목록과 고유 인덱스를 확인할 수 없습니다.'); return out;
    }
    out.screen = mode;
    // 프레임 전환 감지에만 쓰는 임시 값이다. 영속 방 키 또는 내보내기 필드가 아니다.
    out.contextHash = loc.hash ? await fingerprint(loc.hash) : null;
    const attr = mode === 'chat' ? 'data-key' : 'data-message-id';
    const inputs = els.map(el => { const raw = el.getAttribute(attr); return {raw, norm: normalizeId(raw, mode)}; });
    const unknown = inputs.map(({norm}, i) => !norm.special && !norm.normalized ? i : -1)
      .filter(i => i >= 0).sort((a,b) => indexes[b] - indexes[a]);
    const selected = new Set(unknown.slice(0, DIAGNOSTIC_ROW_LIMIT));
    if (unknown.length > selected.size) warn.add('형식 진단은 인덱스가 큰 미확인 행 32개로 제한했습니다.');
    out.rows = await Promise.all(els.map(async (el, i): Promise<Row> => {
      const {raw, norm} = inputs[i];
      const { text, slideCount, activeSlide, uncertain } = rowContent(el, shown);
      if (uncertain) warn.add('활성 답변을 확인할 수 없는 행의 텍스트 지문을 생략했습니다.');
      if (!norm.id && !norm.special) warn.add('확인되지 않은 메시지 ID 형식입니다.');
      return { index: indexes[i]!, ...(selected.has(i) ? {idDiagnostic: diagnoseUnknownId(raw, mode)} : {}), idHash: norm.id ? await fingerprint(norm.id) : null,
        textHash: text && !norm.special ? await fingerprint(text) : null,
        textLength: text.length, slideCount, activeSlide, normalized: norm.normalized, special: norm.special };
    }));
    out.rows.sort((a, b) => a.index - b.index);
  }
  out.warnings = [...warn];
  return out;
}

const anchors = [LIVE, PREVIEW, LIST, 'iframe'].join(',');
const watchedAttributes = new Set([
  'class', 'style', 'hidden', 'inert', 'aria-hidden', 'aria-busy', 'aria-expanded',
  'disabled', 'aria-disabled', 'data-key', 'data-index', 'data-message-id', 'data-testid', 'src'
]);

function elementOf(node: Node): Element | null {
  return node.nodeType === 1 ? node as Element : node.parentElement;
}

export function activatedSlide(m: MutationRecord): boolean {
  const el = elementOf(m.target);
  return m.type === 'attributes' && m.attributeName === 'class' && !!el &&
    el.classList.contains('swiper-slide-active') &&
    !(m.oldValue ?? '').split(/\s+/).includes('swiper-slide-active') &&
    !!el.closest(LIVE + ',' + PREVIEW);
}

export function isRelevantMutation(m: MutationRecord): boolean {
  const el = elementOf(m.target);
  if (!el) return false;
  if (m.type === 'attributes') {
    const attr = m.attributeName ?? '';
    if (!watchedAttributes.has(attr)) return false;
    if (el.closest(anchors)) return true;
    // 삭제된 행 표지나 교체된 목록 표지는 변경 후 선택자로는 잡을 수 없다.
    if (attr === 'data-testid') return m.oldValue === 'saved-room-list-scroll';
    if (attr === 'data-index') return el.hasAttribute('data-key') || el.hasAttribute('data-message-id');
    if (attr === 'data-key' || attr === 'data-message-id') return el.hasAttribute('data-index');
    if (!['hidden', 'inert', 'aria-hidden', 'style', 'class'].includes(attr)) return false;
    // 채팅을 감싸는 요소가 숨겨진 경우만 다시 읽는다.
    return !!el.querySelector(anchors);
  }
  if (el.closest(anchors)) return true;
  if (m.type !== 'childList') return false;
  return [...m.addedNodes, ...m.removedNodes].some(node =>
    node.nodeType === 1 && ((node as Element).matches(anchors) || !!(node as Element).querySelector(anchors)));
}

export type Jump='moved'|'offscreen'|'changed'|'unverified';
// 가상 목록을 밀어 가며 찾지 않는다. 화면에 실제로 남은 같은 행과 답변만 한 번 이동한다.
export async function scrollVerified(doc:Document,loc:Pick<Location,'origin'|'hash'>,marks:Mark[],proof:Proof,live:()=>boolean):Promise<Jump>{
  if(!live()||doc.hidden||!isProof(proof))return 'unverified';
  const route=loc.hash,shown=visibility();
  const candidates=()=>Array.from(doc.querySelectorAll(LIVE)).filter(e=>e.getAttribute('data-index')===String(proof.index)&&visibility()(e));
  const before=candidates(),el=before[0],key=el?.getAttribute('data-key'),original=el?rowContent(el,shown):null;
  const identity=()=>Array.from(doc.querySelectorAll(LIVE)).filter(visibility()).map(e=>[e,e.getAttribute('data-index'),e.getAttribute('data-key')] as const);
  const beforeIdentity=identity();
  const c=await captureFrame(doc,loc);
  if(!live()||doc.hidden||loc.hash!==route||!c.visible||c.screen!=='chat'||compareMarks(marks,evidence(c))!=='same')return 'unverified';
  if(!c.rows.some(r=>r.index===proof.index))return 'offscreen';
  if(!sameRow(atRow(c,proof.index),proof)||!original||original.uncertain||!el||before.length!==1)return 'changed';
  const normalized=normalizeId(key,'chat');
  if(!normalized.id||!original.text)return 'changed';
  const [idHash,textHash]=await Promise.all([fingerprint(normalized.id),fingerprint(original.text)]);
  const again=candidates(),last=rowContent(el,visibility()),afterIdentity=identity();
  if(afterIdentity.length!==beforeIdentity.length||beforeIdentity.some((x,i)=>x.some((v,j)=>v!==afterIdentity[i][j])))return 'unverified';
  if(!live()||doc.hidden||loc.hash!==route||again.length!==1||again[0]!==el||!el.isConnected||el.getAttribute('data-key')!==key||
     idHash!==proof.idHash||textHash!==proof.textHash||last.uncertain||last.text!==original.text||typeof el.scrollIntoView!=='function')return 'changed';
  el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});return 'moved';
}
