// 기호 위치는 UTF-16 인덱스다. 문자열 자체나 코드 포인트는 경계를 넘기지 않는다.
const classes = ['letters', 'digits', 'alphanumeric', 'other', 'empty'] as const;
const reasons = ['missing-attribute', 'empty-value', 'input-too-long', 'whitespace-control',
  'segment-count', 'chat-prefix', 'name-segment', 'number-segment', 'suffix-segment', 'unknown-format'] as const;
type SegmentClass = typeof classes[number];
export const DIAGNOSTIC_ROW_LIMIT = 32;
const SCAN = 256, SEGMENTS = 8;
export interface IdDiagnostic {
  attributePresent: boolean; empty: boolean; rawLength: number; hyphenCount: number;
  hyphenPositions: number[]; segmentLengths: number[]; segmentClasses: SegmentClass[];
  truncated: boolean; reason: typeof reasons[number];
}
const classify = (s: string): SegmentClass => !s ? 'empty' : /^[A-Za-z]+$/.test(s) ? 'letters'
  : /^[0-9]+$/.test(s) ? 'digits' : /^[A-Za-z0-9]+$/.test(s) ? 'alphanumeric' : 'other';

// 일반 행의 정규화 실패 뒤에만 호출한다. 이 분류를 ID 판정에 사용하지 않는다.
export function diagnoseUnknownId(raw: string | null, mode: 'chat' | 'preview'): IdDiagnostic {
  const value = raw ?? '', sample = value.slice(0, SCAN), parts = sample.split('-');
  const positions: number[] = [];
  for (let i = 0; i < sample.length && positions.length < SEGMENTS - 1; i++) if (sample[i] === '-') positions.push(i);
  const head = mode === 'chat' ? 1 : 0;
  const reason = raw === null ? 'missing-attribute' : !value ? 'empty-value' : value.length > SCAN ? 'input-too-long'
    : /[\s\u0000-\u001f\u007f]/u.test(sample) ? 'whitespace-control'
    : parts.length !== head + 3 ? 'segment-count' : head && !/^[A-Za-z]{7}$/.test(parts[0]) ? 'chat-prefix'
    : !/^[A-Za-z]{7}$/.test(parts[head]) ? 'name-segment' : !/^[0-9]{13}$/.test(parts[head+1]) ? 'number-segment'
    : !/^[A-Za-z0-9]{4}$/.test(parts[head+2]) ? 'suffix-segment' : 'unknown-format';
  const kept = parts.slice(0, SEGMENTS);
  return {attributePresent: raw !== null, empty: raw === '', rawLength: value.length, hyphenCount: parts.length-1,
    hyphenPositions: positions, segmentLengths: kept.map(p => p.length), segmentClasses: kept.map(classify),
    truncated: value.length > SCAN || parts.length > SEGMENTS, reason};
}

// 내보내기와 표시용 화이트리스트. 자유문, 원본 키, 임의 속성은 복사하지 않는다.
export function safeDiagnostic(d?: IdDiagnostic): IdDiagnostic | undefined {
  if (!d || !reasons.includes(d.reason) || !Array.isArray(d.segmentClasses) ||
      !Array.isArray(d.segmentLengths) || !Array.isArray(d.hyphenPositions)) return undefined;
  const bounded = (n: number, cap: number) => Number.isSafeInteger(n) && n >= 0 ? Math.min(n, cap) : 0;
  return {attributePresent: d.attributePresent === true, empty: d.empty === true,
    rawLength: bounded(d.rawLength, Number.MAX_SAFE_INTEGER), hyphenCount: bounded(d.hyphenCount, SCAN),
    hyphenPositions: d.hyphenPositions.slice(0,SEGMENTS-1).map(n=>bounded(n,SCAN-1)),
    segmentLengths: d.segmentLengths.slice(0,SEGMENTS).map(n=>bounded(n,SCAN)),
    segmentClasses: d.segmentClasses.slice(0,SEGMENTS).map(c=>classes.includes(c)?c:'other'),
    truncated: d.truncated === true, reason: d.reason};
}
