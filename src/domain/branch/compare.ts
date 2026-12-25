import type { Row, Screen, Snapshot } from '../message/model';

type Alignment = 'same-index' | 'id-anchor' | 'text-anchor' | 'undetermined';
type Range = [number, number] | null;

export interface ComparedRow {
  aIndex: number | null;
  bIndex: number | null;
  idMatch: boolean | null;
  textMatch: boolean | null;
  status: 'matched' | 'different' | 'unobserved' | 'unknown';
}

export interface Comparison {
  alignment: Alignment;
  /** 정렬된 행에서 B 인덱스 − A 인덱스. */
  offset: number | null;
  reason: string;
  rowsA: number;
  rowsB: number;
  rangeA: Range;
  rangeB: Range;
  idMatches: number;
  textMatches: number;
  commonRuns: { aStart: number; bStart: number; length: number }[];
  firstMismatch: { aIndex: number; bIndex: number } | null;
  onlyA: number[];
  onlyB: number[];
  details: ComparedRow[];
}

function range(rows: Row[]): Range {
  let min = Infinity, max = -Infinity;
  for (const { index } of rows) {
    if (!Number.isSafeInteger(index) || index < 0) return null;
    min = Math.min(min, index);
    max = Math.max(max, index);
  }
  return rows.length ? [min, max] : null;
}

function messageScreen(s: Screen): boolean {
  return s === 'chat' || s === 'preview';
}

function value(row: Row, key: 'idHash' | 'textHash'): string | null {
  if (key === 'idHash' && !row.normalized) return null;
  if (key === 'textHash' && row.textLength === 0) return null;
  return row[key] || null;
}

// 중복 지문을 앵커로 고르면 같은 문장이 여러 번 등장한 횟수만큼 임의 정렬이 생긴다.
function unique(rows: Row[], key: 'idHash' | 'textHash') {
  const indexByValue = new Map<string, number | null>();
  for (const row of rows) {
    const hash = value(row, key);
    if (hash !== null) indexByValue.set(hash, indexByValue.has(hash) ? null : row.index);
  }
  return indexByValue;
}

function anchors(a: Row[], b: Row[], key: 'idHash' | 'textHash'): number[] {
  const left = unique(a, key), right = unique(b, key);
  const result: number[] = [];
  for (const [hash, i] of left) {
    const j = right.get(hash);
    if (i != null && j != null) result.push(j - i);
  }
  return result;
}

function equalObserved(a: string | null, b: string | null): boolean | null {
  return a !== null && b !== null ? a === b : null;
}

function unknown(aIndex: number | null, bIndex: number | null): ComparedRow {
  return { aIndex, bIndex, idMatch: null, textMatch: null, status: 'unknown' };
}

export function compareSnapshots(a: Snapshot, b: Snapshot): Comparison {
  const x = a.capture, y = b.capture;
  const result: Comparison = {
    alignment: 'undetermined', offset: null, reason: '',
    rowsA: x.rows.length, rowsB: y.rows.length, rangeA: range(x.rows), rangeB: range(y.rows),
    idMatches: 0, textMatches: 0, commonRuns: [], firstMismatch: null, onlyA: [], onlyB: [], details: [],
  };
  function stop(reason: string): Comparison {
    result.reason = reason;
    // 정렬이 불가능하면 어느 행이 실제로 한쪽에만 있는지도 판정하지 않는다.
    result.details = [...x.rows.map(r => unknown(r.index, null)), ...y.rows.map(r => unknown(null, r.index))];
    return result;
  }

  if (!x.visible || !y.visible || !messageScreen(x.screen) || !messageScreen(y.screen)) {
    return stop('표시된 채팅 또는 미리보기 스냅샷끼리만 비교할 수 있습니다.');
  }
  const left = x.rows.filter(r => !r.special), right = y.rows.filter(r => !r.special);
  if (!left.length || !right.length) return stop('비교 가능한 일반 메시지 행이 없습니다.');
  if (!result.rangeA || !result.rangeB ||
      new Set(x.rows.map(r => r.index)).size !== x.rows.length ||
      new Set(y.rows.map(r => r.index)).size !== y.rows.length) {
    return stop('중복되거나 유효하지 않은 인덱스로 행 위치를 확정할 수 없습니다.');
  }

  let offset = 0;
  if (x.screen === y.screen) {
    const seen = new Set(right.map(r => r.index));
    if (!left.some(r => seen.has(r.index))) return stop('관찰한 인덱스가 겹치지 않습니다.');
    result.alignment = 'same-index';
    result.reason = '같은 화면 형식에서 양쪽이 관찰한 인덱스만 대조했습니다.';
  } else {
    const ids = anchors(left, right, 'idHash'), texts = anchors(left, right, 'textHash');
    const idOffsets = new Set(ids), textOffsets = new Set(texts);
    if (idOffsets.size > 1 || textOffsets.size > 1 ||
        (ids.length && texts.length && ids[0] !== texts[0])) {
      return stop('대응 후보의 인덱스 차이가 일관되지 않습니다.');
    }
    if (ids.length) {
      offset = ids[0];
      result.alignment = 'id-anchor';
      result.reason = '양쪽에서 한 번씩 관찰한 정규화 ID 지문으로 행 위치를 대조했습니다.';
    } else if (texts.length >= 2) {
      offset = texts[0];
      result.alignment = 'text-anchor';
      result.reason = '서로 다른 고유 텍스트 지문 두 개 이상의 일관된 위치로 정렬을 추정했습니다.';
    } else {
      return stop('반복 문장 또는 부족한 대응 근거 때문에 화면 간 정렬을 판정할 수 없습니다.');
    }
  }
  result.offset = offset;
  const byA = new Map(left.map(r => [r.index, r]));
  const byB = new Map(right.map(r => [r.index - offset, r]));
  const positions = [...new Set([...byA.keys(), ...byB.keys()])].sort((i, j) => i - j);
  for (const i of positions) {
    const ar = byA.get(i), br = byB.get(i);
    if (!ar || !br) {
      if (ar) result.onlyA.push(ar.index);
      if (br) result.onlyB.push(br.index);
      result.details.push({ ...unknown(ar?.index ?? null, br?.index ?? null), status: 'unobserved' });
      continue;
    }
    const idMatch = equalObserved(value(ar, 'idHash'), value(br, 'idHash'));
    const textMatch = equalObserved(value(ar, 'textHash'), value(br, 'textHash'));
    const status = textMatch === null ? 'unknown' : textMatch ? 'matched' : 'different';
    result.details.push({ aIndex: ar.index, bIndex: br.index, idMatch, textMatch, status });
    if (idMatch) result.idMatches++;
    if (textMatch) {
      result.textMatches++;
      const run = result.commonRuns.at(-1);
      if (run && run.aStart + run.length === ar.index && run.bStart + run.length === br.index) {
        run.length++;
      } else {
        result.commonRuns.push({ aStart: ar.index, bStart: br.index, length: 1 });
      }
    } else if (textMatch === false && result.firstMismatch === null) {
      // 마지막 메시지의 키만 바뀐 경우에는 내용 불일치로 기록하지 않는다.
      result.firstMismatch = { aIndex: ar.index, bIndex: br.index };
    }
  }
  // 특수 행도 관찰 수에는 포함하되 일반 메시지와 짝짓거나 공통 대사로 세지 않는다.
  for (const r of x.rows) if (r.special) result.details.push(unknown(r.index, null));
  for (const r of y.rows) if (r.special) result.details.push(unknown(null, r.index));
  return result;
}
