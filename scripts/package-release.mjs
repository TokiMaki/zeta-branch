// 배포 ZIP에는 현재 manifest와 패널이 실제로 참조하는 파일만 허용한다.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  constants, chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const release = join(root, 'release');
const tar = process.platform === 'win32' ? 'tar.exe' : 'bsdtar';
const read = (file) => readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
function requireThat(test, message) {
  if (!test) throw new Error(message);
}
function runTar(args) {
  const child = spawnSync(tar, args, { encoding: 'utf8', env: { ...process.env, TZ: 'UTC' } });
  if (child.error) throw new Error(`${tar}: ${child.error.message}. Windows 기본 tar 또는 bsdtar가 필요합니다.`);
  if (child.status !== 0) throw new Error(`${tar}: ${child.stderr || child.status}`);
  return child.stdout;
}
function sameList(a, b) {
  return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
}
function walk(dir, prefix = '') {
  const entries = [];
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const name = prefix + item.name;
    if (item.isDirectory() && (name === 'assets' || name === 'icons')) {
      entries.push(...walk(join(dir, item.name), name + '/'));
    } else {
      requireThat(item.isFile(), '배포 대상에 알 수 없는 디렉터리나 링크가 있습니다.');
      entries.push(name);
    }
  }
  return entries.sort();
}
const pkg = json(join(root, 'package.json'));
const lock = json(join(root, 'package-lock.json'));
const sourceManifest = join(root, 'public', 'manifest.json');
const version = pkg.version;
requireThat(/^\d+\.\d+\.\d+$/.test(version) && lock.version === version
  && lock.packages?.['']?.version === version && json(sourceManifest).version === version,
'패키지, 잠금 파일, 원본 manifest의 버전이 일치해야 합니다.');

const sizes = [16, 32, 48, 128];
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
function iconPaths(dir, manifest) {
  const paths = new Set();
  for (const [label, map] of [['icons', manifest.icons], ['action.default_icon', manifest.action?.default_icon]]) {
    requireThat(map && typeof map === 'object' && !Array.isArray(map)
      && sameList(Object.keys(map), sizes.map(String)), `${label}에는 정확히 네 규격이 필요합니다.`);
    for (const size of sizes) {
      const name = `icons/icon${size}.png`;
      requireThat(map[size] === name, `${label}의 ${size}px 경로가 올바르지 않습니다.`);
      if (paths.has(name)) continue;
      paths.add(name);
      const file = join(dir, name);
      requireThat(lstatSync(file).isFile(), `${name}: 실제 파일이 필요합니다.`);
      const bytes = readFileSync(file);
      requireThat(bytes.length >= 45 && bytes.subarray(0, 8).equals(pngSignature)
        && bytes.readUInt32BE(8) === 13 && bytes.toString('latin1', 12, 16) === 'IHDR'
        && bytes.readUInt32BE(16) === size && bytes.readUInt32BE(20) === size
        && bytes.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex')),
      `${name}: PNG 서명·IHDR 크기 또는 IEND가 일치하지 않습니다.`);
      requireThat(bytes.equals(readFileSync(join(root, 'public', name))), `${name}: 원본 아이콘과 다릅니다.`);
    }
  }
  return [...paths];
}

function validate(dir) {
  requireThat(lstatSync(dir).isDirectory(), '배포 루트는 실제 디렉터리여야 합니다.');
  const actual = walk(dir);
  const manifest = json(join(dir, 'manifest.json'));
  requireThat(sha(join(dir, 'manifest.json')) === sha(sourceManifest)
    && manifest.manifest_version === 3 && manifest.name === 'Zeta Branch'
    && manifest.version === version, '원본과 일치하는 MV3 manifest가 필요합니다.');
  const scripts = manifest.content_scripts.flatMap((entry) => entry.js || []);
  requireThat(manifest.background?.service_worker === 'background.js'
    && manifest.side_panel?.default_path === 'sidepanel.html' && sameList(scripts, ['content.js']),
  '확장의 진입점이 바뀌었습니다. 배포 구성을 검토하세요.');
  const icons = iconPaths(dir, manifest);
  const html = read(join(dir, 'sidepanel.html'));
  const refs = [...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)]
    .map((match) => match[1].replace(/^\/(?!\/)/, ''));
  requireThat(refs.length === 2
    && refs.filter((ref) => /^assets\/sidepanel-[\w-]+\.js$/.test(ref)).length === 1
    && refs.filter((ref) => /^assets\/sidepanel-[\w-]+\.css$/.test(ref)).length === 1,
  '패널은 빌드된 로컬 JS·CSS를 하나씩 참조해야 합니다.');
  requireThat(sameList(actual, ['manifest.json', 'sidepanel.html', 'background.js', 'content.js', ...refs, ...icons]),
    '빌드에 누락·과거 번들·불필요한 파일이 있습니다. 최신 production 빌드를 확인하세요.');
  for (const name of actual.filter((name) => /\.(?:js|css)$/.test(name))) {
    requireThat(!/[#@]\s*sourceMappingURL\s*=/.test(read(join(dir, name))), '배포본에 소스맵 참조가 있습니다.');
  }
  return actual;
}

const args = process.argv.slice(2);
const prepareCandidate = args.length === 1 && args[0] === '--prepare-candidate';
const archivePhase29 = args.length === 1 && args[0] === '--archive-phase29';
const archivePhase2911 = args.length === 1 && args[0] === '--archive-phase2911';
requireThat(args.length === 0 || prepareCandidate || archivePhase29 || archivePhase2911, '알 수 없는 포장 옵션입니다.');
const names = validate(dist);
mkdirSync(release, { recursive: true });
requireThat(lstatSync(release).isDirectory(), '배포 경로는 실제 디렉터리여야 합니다.');
// 기존 동명 배포본이 있는 경우, 이동하거나 덮어쓰지 않고 별도 위치에서 후보를 완전히 검증한다.
const output = prepareCandidate ? join(release, 'candidates') : release;
if (prepareCandidate) {
  mkdirSync(output, { recursive: true });
  requireThat(lstatSync(output).isDirectory(), '후보 경로는 실제 디렉터리여야 합니다.');
}
const final = join(output, `zeta-branch-v${version}.zip`);
const work = mkdtempSync(join(release, '.verify-'));
try {
  const stage = join(work, 'stage');
  const extracted = join(work, 'extracted');
  const archive = join(work, basename(final));
  mkdirSync(join(stage, 'assets'), { recursive: true });
  mkdirSync(join(stage, 'icons'));
  mkdirSync(extracted);
  // 파일 순서·수정 시각을 고정해 동일한 빌드와 도구로 다시 포장할 수 있게 한다.
  const stamp = new Date('2000-01-01T12:00:00Z');
  for (const name of names) {
    const copy = join(stage, name);
    copyFileSync(join(dist, name), copy);
    chmodSync(copy, 0o644);
    utimesSync(copy, stamp, stamp);
  }
  runTar(['--format', 'zip', '-cf', archive, '-C', stage, ...names]);
  const listed = runTar(['-tf', archive]).trimEnd().split(/\r?\n/);
  requireThat(sameList(listed, names), 'ZIP 루트 또는 파일 목록이 다릅니다.');
  runTar(['-xf', archive, '-C', extracted]);
  requireThat(sameList(validate(extracted), names)
    && names.every((name) => readFileSync(join(extracted, name)).equals(readFileSync(join(dist, name)))),
  '독립 압축 해제 후 파일/참조/내용이 빌드와 다릅니다.');
  let previous;
  if (archivePhase29 || archivePhase2911) {
    // 새 ZIP의 독립 압축 해제·내용 검증을 마친 뒤, 해당 승인된 원본만 그대로 보관한다.
    const priorHash = archivePhase2911
      ? 'fc4aa133927efffcf45157c5c2a57757cb156b5063044515232c4465280c7fe6'
      : 'cc7ed02a8f86b1ea313bd612991370eea9f3b2259c675821541912422146b0d9';
    const priorBytes = archivePhase2911 ? 227899 : 216363;
    requireThat(version === '0.1.0' && lstatSync(final).isFile()
      && statSync(final).size === priorBytes && sha(final) === priorHash,
    '승인된 이전 ZIP과 일치하지 않습니다. 기존 파일은 이동하지 않았습니다.');
    const archiveDir = join(release, 'archive');
    mkdirSync(archiveDir, { recursive: true });
    requireThat(lstatSync(archiveDir).isDirectory(), '보관 경로는 실제 디렉터리여야 합니다.');
    // 신규 고유 디렉터리 안에 이동하여 기존 보관본과 충돌하지 않는다.
    const uniqueDir = mkdtempSync(join(archiveDir, archivePhase2911 ? 'phase2911-' : 'phase29-'));
    previous = join(uniqueDir, basename(final));
    requireThat(!existsSync(previous) && lstatSync(final).isFile()
      && sha(final) === priorHash, '보관 대상 또는 원본이 변경되었습니다.');
    renameSync(final, previous);
    console.log(`이전 ZIP 보관 경로: ${previous}`);
    requireThat(lstatSync(previous).isFile() && statSync(previous).size === priorBytes
      && sha(previous) === priorHash, '이동한 보관본의 체크섬 불일치. 새 배포 파일 생성 중단.');
  }
  if (existsSync(final)) {
    // 압축 도구의 타임스탬프 표현이 달라도 같은 내용의 기존 배포본은 그대로 보존한다.
    requireThat(lstatSync(final).isFile()
      && sameList(runTar(['-tf', final]).trimEnd().split(/\r?\n/), names)
      && runTar(['-tvf', final]).trimEnd().split(/\r?\n/).every((line) => line.startsWith('-')),
    '같은 이름의 다른 ZIP이 있습니다. 기존 파일은 덮어쓰지 않았습니다.');
    for (const name of names) {
      const original = readFileSync(join(dist, name));
      const entry = spawnSync(tar, ['-xOf', final, name], { maxBuffer: original.length + 4096, timeout: 15000 });
      requireThat(!entry.error && entry.status === 0 && entry.stdout.equals(original),
        '같은 이름의 다른 ZIP이 있습니다. 기존 파일은 덮어쓰지 않았습니다.');
    }
  } else {
    // 복사 실패 시에도 이전 ZIP은 고유 보관 경로에 남으며, 다른 파일은 덮어쓰지 않는다.
    copyFileSync(archive, final, constants.COPYFILE_EXCL);
    requireThat(sha(final) === sha(archive), '최종 ZIP 체크섬 불일치');
  }
  console.log(JSON.stringify({ artifact: final, version, bytes: statSync(final).size,
    sha256: sha(final), entries: names, extractedAndByteCompared: true,
    ...(previous && { previous, previousSha256: sha(previous) }) }, null, 2));
} finally {
  // 이 실행이 고유하게 생성한 임시 폴더만 정리한다.
  rmSync(work, { recursive: true, force: true });
}
