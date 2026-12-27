#!/usr/bin/env node
/**
 * Static and structural verification suite for JPT 실전 학습장 (PWA + Android APK).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// 1. Extract and syntax-check <script>
const scriptMatch = html.match(/<script>([\s\S]*)<\/script>/);
assert.ok(scriptMatch, 'index.html must contain a <script> block');
const js = scriptMatch[1];
new vm.Script(js);

// 2. Check no prompt: links remain
assert.ok(!/href\s*=\s*["']prompt:/i.test(html), 'index.html must not contain prompt: links');

// 3. Check exSetSession const reassignment fix
const exSetBlock = js.match(/function exSetSession\(k\)\s*\{[\s\S]*?\n\}/);
assert.ok(exSetBlock, 'exSetSession function must exist');
assert.ok(/\blet\s+s\s*=\s*exSetGet\(k\)/.test(exSetBlock[0]), 'exSetSession must declare `let s = exSetGet(k)`');
assert.ok(!/\bconst\s+s\s*=\s*exSetGet\(k\)/.test(exSetBlock[0]), 'exSetSession must not use `const s`');

// 4. Check savewrong calls touchReview
assert.ok(
  /\.js-savewrong[\s\S]*?touchReview\(q\.id\)/.test(js),
  'Mini exam .js-savewrong must call touchReview(q.id)'
);
assert.ok(
  /\.jsf-savewrong[\s\S]*?touchReview\(q2\.id\)/.test(js),
  'Full exam .jsf-savewrong must call touchReview(q2.id)'
);

// 5. Check BACKUP_SKIP excludes sensitive & metadata keys
const skipMatch = js.match(/const BACKUP_SKIP\s*=\s*(\[[\s\S]*?\]);/);
assert.ok(skipMatch, 'BACKUP_SKIP must exist');
const backupSkip = vm.runInNewContext(`(${skipMatch[1]})`);
for (const reqKey of [
  'jpt_data_cache',
  'jpt_data_checked_at',
  'jpt_github_token',
  'jpt_github_gist_id',
  'jpt_cloud_auto',
  'jpt_cloud_synced_at',
  'jpt_local_updated_at',
]) {
  assert.ok(backupSkip.includes(reqKey), `BACKUP_SKIP must include ${reqKey}`);
}

// 6. Check DATA_UPDATE points to remote raw GitHub URL
assert.ok(
  html.includes('https://raw.githubusercontent.com/Chan-Kim-test/jpt-practice-app/main/questions.json'),
  'DATA_UPDATE must point to remote raw GitHub questions.json'
);

// 7. Check all 500 built-in questions, 180 audio, 35 images, sets, CHO_KO intact
const jsLines = js.split('\n');
const endDataLine = jsLines.findIndex((l) => l.includes('const _lsMem'));
assert.ok(endDataLine > 0, 'Could not locate data/state boundary');
const dataCtx = {};
vm.runInNewContext(
  jsLines.slice(0, endDataLine).join('\n') +
    '\nthis.__data = { ALL, LISTEN_ALL, READ_ALL, ART, CHO_KO };',
  dataCtx
);
const { ALL, LISTEN_ALL, READ_ALL, ART, CHO_KO } = dataCtx.__data;
assert.equal(ALL.length, 500, 'Expected 500 built-in questions');
assert.equal(LISTEN_ALL.length, 180, 'Expected 180 listening questions');
assert.equal(READ_ALL.length, 314, 'Expected 314 reading questions');

const idSet = new Set();
const otaJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'questions.json'), 'utf8'));
for (const q of otaJson.questions || []) idSet.add(q.id);
for (const q of ALL) {
  // Intentional OTA overwrite: built-in P4/P8 ids may appear in questions.json
  // as set-form replacements (applyDataPayload swaps them in by id).
  const intentionalOverwrite = /^(p4|p8)-\d+$/.test(q.id) && idSet.has(q.id);
  assert.ok(!idSet.has(q.id) || intentionalOverwrite, `Duplicate question ID: ${q.id}`);
  idSet.add(q.id);
  assert.ok(Array.isArray(q.choices) && q.choices.length >= 3 && q.choices.length <= 4, `Bad choices: ${q.id}`);
  assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < q.choices.length, `Bad answer index: ${q.id}`);
}

const audioFiles = new Set(fs.readdirSync(path.join(ROOT, 'audio')));
const imageFiles = new Set(fs.readdirSync(path.join(ROOT, 'images')));
const packMatch = js.match(/const AUDIO_PACK\s*=\s*(\{[\s\S]*?\});/);
assert.ok(packMatch, 'AUDIO_PACK must exist');
const AUDIO_PACK = vm.runInNewContext(`(${packMatch[1]})`);

assert.equal(Object.keys(ART).length, 35, 'Expected 35 Part 1 ART scenes');
for (const key of Object.keys(ART)) {
  assert.ok(imageFiles.has(`${key}.svg`), `Missing illustration: images/${key}.svg`);
}

for (const q of ALL) {
  if (q.art || q.listen) {
    const pk = AUDIO_PACK[q.id];
    const file = pk ? `pack-${pk[0]}.mp3` : `${q.id}.mp3`;
    assert.ok(audioFiles.has(file), `Missing audio for ${q.id}: audio/${file}`);
  }
  if (q.part === 'P1' || q.part === 'P2') {
    for (const c of q.choices) {
      assert.ok(Boolean(CHO_KO[c]), `Missing CHO_KO translation for ${q.id}: ${c}`);
    }
  }
}

for (const [name, count, len] of [['EX_SET_IDS', 10, 32], ['FULL_SET_IDS', 7, 200]]) {
  const sm = js.match(new RegExp(`const ${name}\\s*=\\s*(\\[[\\s\\S]*?\\]);`));
  assert.ok(sm, `${name} must exist`);
  const arr = vm.runInNewContext(`(${sm[1]})`);
  assert.equal(arr.length, count, `${name} must have ${count} sets`);
  arr.forEach((set, idx) => {
    assert.equal(set.length, len, `${name} set ${idx + 1} must have ${len} questions`);
    const seen = new Set();
    for (const id of set) {
      assert.ok(idSet.has(id), `${name} references unknown id ${id}`);
      assert.ok(!seen.has(id), `${name} set ${idx + 1} has duplicate id ${id}`);
      seen.add(id);
    }
  });
}

// 7b. FULL_SET_IDS Part 4/8 slots must be group-contiguous (set-form layout):
// P4 20 slots = 5-6 whole sets, P8 30 slots = 7 whole sets + first 2 of another.
{
  const qById = new Map((otaJson.questions || []).map((q) => [q.id, q]));
  const sm = js.match(/const FULL_SET_IDS\s*=\s*(\[[\s\S]*?\]);/);
  const fullSets = vm.runInNewContext(`(${sm[1]})`);
  const checkRuns = (ids, part, setIdx) => {
    const runs = [];
    for (const id of ids) {
      const q = qById.get(id);
      assert.ok(q && q.part === part && q.groupId, `FULL set ${setIdx + 1} ${part} slot ${id} must be a set-form question`);
      if (runs.length && runs[runs.length - 1].gid === q.groupId) runs[runs.length - 1].qs.push(q);
      else runs.push({ gid: q.groupId, qs: [q] });
    }
    const seenGid = new Set();
    runs.forEach((run, ri) => {
      assert.ok(!seenGid.has(run.gid), `FULL set ${setIdx + 1} ${part} group ${run.gid} must be contiguous`);
      seenGid.add(run.gid);
      run.qs.forEach((q, qi) => {
        assert.equal(q.groupOrder, qi + 1, `FULL set ${setIdx + 1} ${part} ${run.gid} must start at groupOrder 1 in order`);
      });
      const total = run.qs[0].groupTotal;
      const isP8Tail = part === 'P8' && ri === runs.length - 1;
      assert.ok(run.qs.length === total || (isP8Tail && run.qs.length === 2),
        `FULL set ${setIdx + 1} ${part} ${run.gid} run length ${run.qs.length} must equal groupTotal ${total}` + (isP8Tail ? ' or be the 2-question tail' : ''));
    });
    return runs.length;
  };
  fullSets.forEach((set, idx) => {
    const p4Runs = checkRuns(set.slice(80, 100), 'P4', idx);
    assert.ok(p4Runs === 5 || p4Runs === 6, `FULL set ${idx + 1} P4 must use 5-6 recordings, got ${p4Runs}`);
    const p8Runs = checkRuns(set.slice(170, 200), 'P8', idx);
    assert.equal(p8Runs, 8, `FULL set ${idx + 1} P8 must use 8 passages, got ${p8Runs}`);
  });
}

// 8. Check PWA manifest, questions.json, icons, and Capacitor config
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
assert.ok(manifest.name && manifest.short_name && manifest.id && Array.isArray(manifest.icons), 'Invalid manifest.webmanifest');
const qJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'questions.json'), 'utf8'));
assert.ok(typeof qJson.version === 'number' && Array.isArray(qJson.questions), 'Invalid questions.json');
assert.ok(fs.existsSync(path.join(ROOT, 'icons/icon-192.png')), 'Missing icons/icon-192.png');
assert.ok(fs.existsSync(path.join(ROOT, 'icons/icon-512.png')), 'Missing icons/icon-512.png');
const capCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'capacitor.config.json'), 'utf8'));
assert.equal(capCfg.appId, 'com.jptcoach.app', 'capacitor.config.json appId mismatch');

// 9. Check sw.js Range guard, v19 cache, network-first navigation, and v1.0.1-v1.0.15 invariants
const swText = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
assert.ok(swText.includes("request.headers.has('range')"), 'sw.js must skip Range requests');
assert.ok(swText.includes('jpt-practice-app-v19'), 'sw.js CACHE_NAME must be bumped to v19');
assert.ok(swText.includes('./basics-n3.js'), 'sw.js APP_SHELL must include ./basics-n3.js');
assert.ok(swText.includes("request.mode === 'navigate'"), 'sw.js must serve HTML network-first');

const buildWebText = fs.readFileSync(path.join(ROOT, 'scripts/build-web.mjs'), 'utf8');
assert.ok(buildWebText.includes("'basics-n3.js'"), 'scripts/build-web.mjs FILES must include basics-n3.js');

assert.ok(
  /function exGrade\(\)[\s\S]*?touchReview\(q\.id\)[\s\S]*?examCur\.saved\s*=\s*true/.test(js),
  'exGrade() must auto-save wrong answers to wrong status + 24h review queue'
);
assert.ok(
  /function fGrade\(\)[\s\S]*?touchReview\(q\.id\)[\s\S]*?fullCur\.saved\s*=\s*true/.test(js),
  'fGrade() must auto-save wrong answers to wrong status + 24h review queue'
);
assert.ok(
  /function exReviewCard\([\s\S]*?data-revplay=[\s\S]*?causeTagsHTML\(q\)/.test(js),
  'exReviewCard() must include inline audio replay (data-revplay) and cause tagging (causeTagsHTML)'
);
assert.ok(
  js.includes('jpt_rvstage_') && js.includes('REVIEW_STAGE2_MS') && js.includes('function promoteReview('),
  '2-stage spaced repetition (24h -> 7d) must be present'
);
assert.ok(
  js.includes('function buildExamSummaryText(') && js.includes('js-copyres') && js.includes('jsf-copyres'),
  'Mock exam result summary copy helper and buttons must be present'
);
assert.ok(
  html.includes('https://m.jpt.co.kr/receipt/examSchList.php'),
  'Official JPT exam schedule link must be present in #ddayEditor'
);
assert.ok(
  js.includes('function prepareCleanPcm(') &&
    js.includes('function warmLiveAudioCtx(') &&
    js.includes('function encodePcmWavBlob(') &&
    js.includes('function buildQuestionClip(') &&
    js.includes('function verifyFixedPackLayout(') &&
    js.includes('const APP_VERSION = "1.0.15"') &&
    js.includes('loading="lazy" decoding="async"'),
  'Web Audio engine, warm-up dither PCM WAV, APP_VERSION 1.0.15, and lazy image decoding must be present'
);

// 9a0. Check v1.0.14-v1.0.15 interactive audio seek bar, 95m LC/RC split, live broadcast, OMR filters & analytics
for (const seekMarker of [
  'function audioSeekBarHTML(',
  'function paintSeekUI(',
  'function seekQuestion(',
  'function skipQuestionAudio(',
  'function syncWebRateChange(',
  'data-aseek',
  'data-askip',
  'FULL_LC_LIMIT',
  'FULL_RC_LIMIT',
  'function fStartRC(',
  'data-fflag',
  'data-fclear',
  'data-exlg',
  'artLightbox',
  'function fStartLive(',
  'function fStopLive(',
  'function playSoundCheck(',
  'fullSheetFilter',
  'data-exflag',
  'data-exclear',
  'data-practicepart',
  'lisOk',
]) {
  assert.ok(js.includes(seekMarker), `v1.0.15 marker missing: ${seekMarker}`);
}

// 9a. Check grouped P4/P8 multi-question set support & Muse overhaul guide
assert.ok(
  fs.existsSync(path.join(ROOT, 'docs/실전개편-지침서.md')),
  'docs/실전개편-지침서.md must exist'
);
for (const fnMarker of [
  'function groupMembersIn(',
  'function groupSpanIn(',
  'function examGroupRange(',
  'function renderGroupedQuiz(',
  'function clipCacheKeyOf(',
  'function isPlayingQ(',
]) {
  assert.ok(js.includes(fnMarker), `Grouped-set helper missing: ${fnMarker}`);
}

// 9a2. Check v1.0.12/v1.0.13 620 focus mode & 540-item N3 basics pack invariants
assert.ok(html.includes('data-lvl="n43"'), '620 focus filter button data-lvl="n43" must exist');
assert.ok(html.includes('data-area="basics"'), 'Basics tab data-area="basics" must exist');
assert.ok(html.includes('src="./basics-n3.js"'), 'index.html must load ./basics-n3.js');
for (const marker of [
  'function matchLvl(',
  'function buildFocus620Ids(',
  'function startFocus620(',
  'const BASICS_DATA',
  'const BASICS_DAYS',
  'function speakBasicsText(',
  'function renderBasics(',
]) {
  assert.ok(js.includes(marker), `620 focus / basics marker missing: ${marker}`);
}
{
  const extraCode = fs.readFileSync(path.join(ROOT, 'basics-n3.js'), 'utf8');
  const bMatch = js.match(/const BASICS_DATA\s*=\s*(\[[\s\S]*?\n\]);/);
  const dayMatch = js.match(/const BASICS_BASE_DAY\s*=\s*(\{[\s\S]*?\n\});/);
  assert.ok(bMatch && dayMatch, 'BASICS_DATA and BASICS_BASE_DAY must be parseable');
  const bCtx = { window: {} };
  vm.runInNewContext(
    `${extraCode}\nconst _base = ${bMatch[1]};\nconst _dmap = ${dayMatch[1]};\n_base.forEach(x => { if (!x.day) x.day = _dmap[x.id] || 0; });\nthis.ALL_BASICS = _base.concat(this.window.BASICS_N3_EXTRA || []);`,
    bCtx
  );
  const items = bCtx.ALL_BASICS;
  assert.equal(items.length, 540, `Expected 540 total basics items, got ${items.length}`);
  const idSet = new Set();
  const catCnt = {};
  const dayCnt = {};
  for (const it of items) {
    assert.ok(it.id && !idSet.has(it.id), `Duplicate or missing basics id: ${it.id}`);
    idSet.add(it.id);
    assert.ok(it.day >= 1 && it.day <= 15, `Invalid basics day on ${it.id}: ${it.day}`);
    assert.ok(!String(it.title).includes('<rt></rt>') && !String(it.ex).includes('<rt></rt>'), `Empty <rt> tag in ${it.id}`);
    catCnt[it.cat] = (catCnt[it.cat] || 0) + 1;
    dayCnt[it.day] = (dayCnt[it.day] || 0) + 1;
  }
  assert.deepEqual(catCnt, { particle: 14, conj: 12, grammar: 100, listen: 44, kanji: 370 }, `Unexpected basics category counts: ${JSON.stringify(catCnt)}`);
  for (let d = 1; d <= 15; d++) {
    assert.ok((dayCnt[d] || 0) >= 20, `Day ${d} has too few items: ${dayCnt[d] || 0}`);
  }
}

// 9b. Check Chrome PWA persistence hardening invariants
for (const marker of [
  'jpt_practice_vault',
  'hydrateFromIdbVault',
  'ensurePersistentStorage',
  'flushOnBackground',
  'updateViaCache',
  'addEventListener("storage"',
]) {
  assert.ok(js.includes(marker), `Chrome PWA persistence marker missing: ${marker}`);
}

// 10. Check persistent Android signing configuration & keystore safety invariants
const gradleText = fs.readFileSync(path.join(ROOT, 'android/app/build.gradle'), 'utf8');
assert.ok(
  gradleText.includes('signingConfigs') && gradleText.includes('ANDROID_KEYSTORE_FILE'),
  'android/app/build.gradle must configure signingConfigs with ANDROID_KEYSTORE_FILE'
);
const releaseWf = fs.readFileSync(path.join(ROOT, '.github/workflows/release-android-apk.yml'), 'utf8');
assert.ok(
  releaseWf.includes('assembleRelease') &&
    releaseWf.includes('ANDROID_KEYSTORE_BASE64') &&
    releaseWf.includes('apksigner'),
  'release-android-apk.yml must build signed assembleRelease with ANDROID_KEYSTORE_BASE64 and verify via apksigner'
);
const gitignoreText = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
for (const pat of ['*.keystore', '*.jks', '*.p12']) {
  assert.ok(gitignoreText.includes(pat), `.gitignore must exclude ${pat}`);
}
function scanNoKeystores(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanNoKeystores(full);
    else assert.ok(!/\.(keystore|jks|p12)$/i.test(entry.name), `Keystore file must not be inside repo: ${full}`);
  }
}
scanNoKeystores(ROOT);
if (fs.existsSync(path.join(ROOT, 'android'))) scanNoKeystores(path.join(ROOT, 'android'));

// 11. Unit-test normalizeGhToken sanitization against non-ISO-8859-1 chars & fine-grained PATs
const normMatch = js.match(/function normalizeGhToken\(raw\)\s*\{[\s\S]*?\n\}/);
assert.ok(normMatch, 'normalizeGhToken helper must exist');
const normCtx = {};
vm.runInNewContext(`${normMatch[0]}\nthis.normalizeGhToken = normalizeGhToken;`, normCtx);
const ng = normCtx.normalizeGhToken;
assert.equal(ng('토큰: ghp_1234567890abcdefghij123456\u200B').token, 'ghp_1234567890abcdefghij123456');
assert.equal(ng('Bearer ghp_1234567890abcdefghij123456').token, 'ghp_1234567890abcdefghij123456');
assert.equal(ng('github_pat_1234567890abcdefghij123456').kind, 'fine');
assert.ok(ng('github_pat_1234567890abcdefghij123456').error.includes('Fine-grained'));
assert.equal(ng('한글토큰…').kind, 'invalid');
assert.ok(ng('한글토큰…').error.includes('영문·숫자 외 문자'));
assert.equal(ng('  \u200B  ').kind, 'empty');

execFileSync('node', ['--check', 'scripts/build-web.mjs', 'sw.js', 'basics-n3.js'], {
  cwd: ROOT,
  stdio: 'inherit',
});
execFileSync('python3', ['-m', 'py_compile', 'scripts/generate-icons.py'], {
  cwd: ROOT,
  stdio: 'inherit',
});

console.log('All verification checks passed! (500 built-in + OTA questions, 180 audio refs, 35 built-in images, 7 full sets, v1.0.15, seek bar, 95m LC/RC exam, live broadcast, OMR filters, analytics, grouped sets, 620 focus & 540-item N3 pack, scripts, PWA, Capacitor)');
