// S-07 합성 데이터 실험. 제타의 실제 식별자 형식을 가정하지 않는다.
import assert from 'node:assert/strict';
import test from 'node:test';

const points = new Map([
  ['p1', { owner: 'A', scene: '편지를 받았다', original: '보관' }],
  ['p2', { owner: 'B', scene: '답장을 쓸까?', original: '보류' }],
  ['p3', { owner: 'A', scene: '편지를 받았다', original: '전달' }],
]);

function lineage(routes, id) {
  const seen = new Set();
  while (id !== null) {
    if (seen.has(id)) throw Error('순환');
    seen.add(id);
    const route = routes.get(id);
    if (!route) throw Error('갈래 없음');
    if (route.from === null) break;
    const point = points.get(route.from);
    if (!point) throw Error('분기점 없음');
    id = point.owner;
  }
  return [...seen].reverse();
}

function add(routes, id, from, choice) {
  if (routes.has(id)) {
    assert.deepEqual(routes.get(id), { from, choice }, '기존 연결 충돌');
    return;
  }
  const candidate = new Map(routes).set(id, { from, choice });
  lineage(candidate, id);
  routes.set(id, { from, choice });
}

function sample() {
  const routes = new Map();
  add(routes, 'A', null, null);
  add(routes, 'B', 'p1', '개봉');
  add(routes, 'D', 'p2', '답장');
  add(routes, 'C', 'p1', '반송');
  return routes;
}

test('생성 순서와 관계없이 형제와 손자 갈래를 구별한다', () => {
  const routes = sample();
  assert.deepEqual(lineage(routes, 'C'), ['A', 'C']);
  assert.deepEqual(lineage(routes, 'D'), ['A', 'B', 'D']);
  assert.equal(points.get('p1').original, '보관');
});

test('같은 사건은 한 번, 같은 대사의 다른 장면은 별도로 기록한다', () => {
  const routes = sample();
  add(routes, 'B', 'p1', '개봉');
  add(routes, 'E', 'p3', '개봉');
  assert.equal(routes.size, 5);
  assert.notEqual(routes.get('B').from, routes.get('E').from);
});

test('부모 충돌과 미확인 분기점을 거부하고 기존 기록을 보존한다', () => {
  const routes = sample();
  assert.throws(() => add(routes, 'C', 'p2', '반송'), /충돌/);
  assert.throws(() => add(routes, 'F', 'unknown', null), /분기점 없음/);
  assert.equal(routes.get('C').from, 'p1');
  assert.equal(routes.size, 4);
});

test('잘못된 복원 자료의 순환과 누락을 찾는다', () => {
  const routes = sample();
  routes.set('A', { from: 'p2' });
  assert.throws(() => lineage(routes, 'B'), /순환/);
  routes.delete('A');
  assert.throws(() => lineage(routes, 'B'), /갈래 없음/);
});
