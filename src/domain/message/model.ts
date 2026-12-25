import type {IdDiagnostic} from './idDiagnostics';

export type Screen = 'not-connected' | 'main' | 'chat' | 'saved-rooms' | 'preview' | 'loading' | 'unknown';

export interface Row {
  index: number;
  idHash: string | null;
  textHash: string | null;
  textLength: number;
  slideCount: number;
  activeSlide: boolean;
  special: boolean;
  normalized: boolean;
  idDiagnostic?: IdDiagnostic;
}

export interface Room {
  index: number;
  title: string | null;
  titleDuplicate: boolean;
  previewHash: string | null;
  previewDuplicate: boolean;
  selectable: boolean;
}

export interface FrameCapture {
  screen: Screen;
  rows: Row[];
  rooms: Room[];
  collectedAt: number;
  visible: boolean;
  contextHash: string | null;
  warnings: string[];
}

export interface Snapshot {
  id: string;
  name: string;
  capture: FrameCapture;
  createdAt: number;
}

export interface NormalizedId {
  id: string | null;
  special: boolean;
  normalized: boolean;
}

// 관찰된 표본만 대응시킨다. 이 형식을 서비스 전체의 고정 규격으로 가정하지 않는다.
const previewId = /^[A-Za-z]{7}-[0-9]{13}-[A-Za-z0-9]{4}$/;
const chatPrefix = /^[A-Za-z]{7}-/;
const specialChatRow = /^[A-Za-z]{5}-[A-Za-z]{5}$/;

export function normalizeId(raw: unknown, mode: 'chat' | 'preview'): NormalizedId {
  const missing = { id: null, special: false, normalized: false };
  // 정상 후보는 최대 34자다. 과대 입력 전체를 스캔하지 않고 기존 허용 범위를 유지한다.
  if (typeof raw !== 'string' || raw.length > 34 || /[\s\u0000-\u001f\u007f]/u.test(raw)) return missing;

  let id = raw;
  if (mode === 'chat') {
    if (specialChatRow.test(raw)) return { ...missing, special: true };
    const prefix = chatPrefix.exec(raw);
    if (!prefix) return missing;
    id = raw.slice(prefix[0].length);
  }
  return previewId.test(id) ? { id, special: false, normalized: true } : missing;
}

// 화면 구성에 따른 개행 차이만 줄인다. 내부 공백과 문장부호·대소문자는 증거로 남긴다.
export function normalizeText(value: string): string {
  return value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
}

// 브라우저 안에서만 사용하는 비교 지문이다. 익명화나 영속적인 방 식별자가 아니다.
export async function fingerprint(value: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
}
