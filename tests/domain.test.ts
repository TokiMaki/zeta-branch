import { describe, expect, it } from 'vitest';
import { compareSnapshots } from '../src/domain/branch/compare';
import { fingerprint, normalizeId, normalizeText, type Row, type Screen, type Snapshot } from '../src/domain/message/model';

function row(index: number, textHash: string | null, idHash: string | null = null): Row {
  return { index, textHash, idHash, textLength: textHash?.length ?? 0, normalized: idHash !== null,
    slideCount: 0, activeSlide: false, special: false };
}

function snap(rows: Row[], screen: Screen = 'chat'): Snapshot {
  return { id: 'sample', name: '합성', createdAt: 1,
    capture: { rows, screen, rooms: [], collectedAt: 1, visible: true, contextHash: null, warnings: [] } };
}

describe('메시지 지문', () => {
  const id = 'example-1700000000000-Ab12';
  const chatKey = 'message-' + id;
  const missing = { id: null, special: false, normalized: false };
  it('실제 채팅은 첫 접두어만 제거하고 미리보기는 그대로 유지한다', () => {
    const rowId = { id, special: false, normalized: true };
    expect(normalizeId(chatKey, 'chat')).toEqual(rowId);
    expect(normalizeId(id, 'preview')).toEqual(rowId);
    expect(normalizeId(chatKey, 'preview')).toEqual(missing);
    expect(normalizeId(id, 'chat')).toEqual(missing);
  });
  it('채팅과 미리보기의 같은 메시지가 대소문자를 보존해 대응한다', () => {
    const mixed = 'eXamPle-1700000000000-aB12';
    const chat = normalizeId('MeSsage-' + mixed, 'chat');
    expect(chat.id).toBe(mixed);
    expect(normalizeId(mixed, 'preview')).toEqual(chat);
    expect(normalizeId(mixed.toLowerCase(), 'preview').id).not.toBe(chat.id);
  });
  it('특수 행 후보는 채팅에서만 구분하며 비교 ID를 부여하지 않는다', () => {
    expect(normalizeId('abcde-fghij', 'chat')).toEqual({ ...missing, special: true });
    expect(normalizeId('abcde-fghij', 'preview')).toEqual(missing);
    for (const raw of ['abcde_fghij', 'abcde-1ghij', 'abcdefghijk', 'abcde-fghij\n']) {
      expect(normalizeId(raw, 'chat')).toEqual(missing);
    }
  });
  it('잘못된 구분자·숫자 영역·접두어·접미어는 정규화하지 않는다', () => {
    for (const candidate of ['example_1700000000000-Ab12', 'example-1700000000000_Ab12',
      'example-170000000000-Ab12', 'example-17000000000000-Ab12', 'example-170000000000x-Ab12',
      'exampl1-1700000000000-Ab12', 'example-1700000000000-Ab_2', 'example-1700000000000-Ab123']) {
      expect(normalizeId(candidate, 'preview')).toEqual(missing);
      expect(normalizeId('message-' + candidate, 'chat')).toEqual(missing);
    }
    for (const prefix of ['msg-', 'messag1-', 'message_', 'messages-']) {
      expect(normalizeId(prefix + id, 'chat')).toEqual(missing);
    }
  });
  it('비문자 입력·공백·제어문자는 잘라내거나 허용하지 않는다', () => {
    for (const raw of [null, undefined, 12, '', ' '.repeat(26)]) {
      expect(normalizeId(raw, 'preview')).toEqual(missing);
      expect(normalizeId(raw, 'chat')).toEqual(missing);
    }
    for (const raw of [' ' + id, id + '\n', id + ' ', id + '\r', id.replace('A', '\t'),
      id.replace('x', '\0'), id.replace('x', '\u007f'), id.replace('x', '\u200b')]) {
      expect(normalizeId(raw, 'preview')).toEqual(missing);
      expect(normalizeId('message-' + raw, 'chat')).toEqual(missing);
    }
  });
  it('화면 개행과 유니코드 정규형만 정리하고 내부 공백 차이는 유지한다', () => {
    expect(normalizeText('  A\r\n\u1100\u1161  ')).toBe('A\n가');
    expect(normalizeText('A  B')).not.toBe(normalizeText('A B'));
  });
  it('로컬 SHA-256 표준 지문을 반환한다', async () => {
    expect(await fingerprint('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('관찰 구간 비교', () => {
  it('동일 캡처에서 특수 행을 공통 대사나 고유 메시지로 세지 않는다', () => {
    const a = snap([{ ...row(0, 'intro'), special: true }, row(1, 'A', 'a'), row(2, 'B', 'b')]);
    expect(compareSnapshots(a, a)).toMatchObject({ alignment: 'same-index', offset: 0, rowsA: 3,
      rangeA: [0, 2], idMatches: 2, textMatches: 2, commonRuns: [{ aStart: 1, bStart: 1, length: 2 }],
      firstMismatch: null, onlyA: [], onlyB: [] });
  });
  it('재발급된 ID, 공통 도입부, 최초로 다른 내용 및 한쪽만 관찰한 끝행을 분리한다', () => {
    const a = snap([row(1, 'p', 'a'), row(2, 'r', 'b'), row(3, 's', 'c')]);
    const b = snap([row(1, 'p', 'd'), row(2, 't', 'e')]);
    expect(compareSnapshots(a, b)).toMatchObject({ idMatches: 0, textMatches: 1,
      commonRuns: [{ aStart: 1, bStart: 1, length: 1 }], firstMismatch: { aIndex: 2, bIndex: 2 },
      onlyA: [3], onlyB: [] });
  });
  it('앞부분 누락과 중간 구멍이 있는 관찰을 삭제·분기로 오인하지 않는다', () => {
    const a = snap([row(1, 'p'), row(2, 'q'), row(3, 'r'), row(4, 's')], 'preview');
    const b = snap([row(2, 'q'), row(4, 's')], 'preview');
    expect(compareSnapshots(a, b)).toMatchObject({ firstMismatch: null, onlyA: [1, 3], onlyB: [],
      commonRuns: [{ aStart: 2, bStart: 2, length: 1 }, { aStart: 4, bStart: 4, length: 1 }] });
  });
  it('중복 문장은 같은 화면의 인덱스로 비교하고 교차 화면 앵커로 쓰지 않는다', () => {
    const rows = [row(2, 'echo'), row(3, 'echo')];
    expect(compareSnapshots(snap(rows), snap(rows)).textMatches).toBe(2);
    expect(compareSnapshots(snap(rows), snap(rows, 'preview'))).toMatchObject({
      alignment: 'undetermined', offset: null, firstMismatch: null, onlyA: [], onlyB: [] });
  });
  it('부분 미리보기의 다른 시작 인덱스를 고유 ID로 양방향 정렬한다', () => {
    const a = snap([row(4, 'aa', 'one'), row(5, 'bb', 'two')]);
    const b = snap([row(13, 'aa', 'one'), row(14, 'bb', 'two')], 'preview');
    expect(compareSnapshots(a, b)).toMatchObject({ alignment: 'id-anchor', offset: 9, idMatches: 2, textMatches: 2 });
    expect(compareSnapshots(b, a).offset).toBe(-9);
  });
  it('ID가 다르면 서로 다른 고유 텍스트 두 개 이상으로만 교차 화면 정렬을 추정한다', () => {
    const a = snap([row(5, 'alpha', 'i'), row(6, 'beta', 'j')]);
    const b = snap([row(2, 'alpha', 'k'), row(3, 'beta', 'l')], 'preview');
    expect(compareSnapshots(a, b)).toMatchObject({ alignment: 'text-anchor', offset: -3, textMatches: 2, idMatches: 0 });
    expect(compareSnapshots(a, snap([row(2, 'alpha', 'k')], 'preview')).alignment).toBe('undetermined');
  });
  it('충돌하는 앵커나 중복 인덱스에 임의 순서를 적용하지 않는다', () => {
    const a = snap([row(1, 'p', 'a'), row(2, 'q', 'b')]);
    const b = snap([row(1, 'q', 'b'), row(2, 'p', 'a')], 'preview');
    expect(compareSnapshots(a, b).alignment).toBe('undetermined');
    expect(compareSnapshots(a, snap([row(1, 'a'), row(1, 'b')])).alignment).toBe('undetermined');
  });
  it('재진입 시 마지막 키만 달라도 내용 불일치로 보지 않는다', () => {
    const a = snap([row(1, 'p', 'a'), row(2, 'q', 'b')]);
    const b = snap([row(1, 'p', 'a'), row(2, 'q', 'c')]);
    expect(compareSnapshots(a, b)).toMatchObject({ firstMismatch: null, idMatches: 1, textMatches: 2 });
  });
  it('누락된 텍스트는 같은 null 또는 빈 텍스트의 지문과 일치하지 않는다', () => {
    const a = snap([row(1, null, 'a'), { ...row(2, 'hash-of-empty'), textLength: 0 }]);
    expect(compareSnapshots(a, a)).toMatchObject({ idMatches: 1, textMatches: 0, firstMismatch: null,
      details: [{ status: 'unknown', textMatch: null }, { status: 'unknown', textMatch: null }] });
  });
  it('겹치지 않는 범위, 비활성 프레임과 비메시지 화면은 판정하지 않는다', () => {
    const a = snap([row(1, 'a')]);
    const hidden = snap([row(1, 'a')]); hidden.capture.visible = false;
    for (const b of [snap([row(2, 'b')]), hidden, snap([], 'saved-rooms'), snap([])]) {
      expect(compareSnapshots(a, b)).toMatchObject({ alignment: 'undetermined', offset: null, firstMismatch: null });
    }
  });
});

it('길이만 맞는 임의 문자열과 관찰 근거가 없는 구형 영숫자 키를 거부한다', () => {
  for (const raw of ['!'.repeat(26), '가'.repeat(26), 'A'.repeat(25) + '_', '-'.repeat(26),
    'A'.repeat(25) + '\u200b', 'aB12'.repeat(6) + 'Z9']) {
    expect(normalizeId(raw, 'preview').normalized).toBe(false);
    expect(normalizeId('Example-' + raw, 'chat').id).toBeNull();
  }
  expect(normalizeId('?'.repeat(11), 'chat').special).toBe(false);
});
