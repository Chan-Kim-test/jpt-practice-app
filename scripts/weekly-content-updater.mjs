#!/usr/bin/env node
/**
 * Weekly JPT Listening (Part 1-4) + Reading (Part 5-8) OTA Content Updater
 * Uses GEMINI_API_KEY env var (via GitHub Actions Secrets) to generate 8 fresh
 * JPT questions (P1-P8), synthesizes Japanese MP3s for P1-P4 via generate-ota-audio.py,
 * and updates questions.json + audio/ota-YYYYMMDD-p*.mp3.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const FEED_PATH = path.join(ROOT, 'questions.json');
const AUDIO_DIR = path.join(ROOT, 'audio');
const RAW_AUDIO_BASE = 'https://raw.githubusercontent.com/Chan-Kim-test/jpt-practice-app/main/audio';
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const ART_SCENES = {
  gate: '駅の改札口で男の人が切符を入れている',
  meeting: '会議室で女の人がスクリーンの前で説明している',
  cafe: 'カフェのカウンターで店員がお客さんにコーヒーを渡している',
  desk: '事務所の机で男の人がパソコンを使って仕事をしている',
  train: '電車の中で女の人が座って本を読んでいる',
  warehouse: '倉庫でフォークリフトが荷物を載せたパレットを運んでいる',
  site: '工事現場で作業員がヘルメットをかぶって足場の上で作業している',
  library: '図書館で男の人が本棚から本を取っている',
  airport: '空港のカウンターで女の人が荷物を預けている',
  salon: '美容師がお客さんの髪を切っている',
  clinic: '看護師が患者に薬を渡している',
  pool: 'プールで男の人が泳いでいる',
  kitchen: '台所で女の人が鍋で料理をしている',
  ironing: '男の人がシャツにアイロンをかけている',
  garden: '女の人が植木に水をやっている',
  bicycle: '男の人が自転車に乗っている',
  elevator: '人たちがエレベーターの前で待っている',
  konbini: '店員がレジでお金を受け取っている',
  packing: '女の人が箱にテープを貼っている',
  crosswalk: '子どもたちが横断歩道を渡っている',
  hiking: '人々が山の道を登っている',
  cinema: '映画館で観客が席に座って映画を見ている',
  cart: 'スーパーで女の人がカートを押している',
  taxi: '男の人がタクシーに乗り込んでいる',
  dogwalk: '女の人が犬を連れて歩いている',
  birthday: '女の人がケーキのろうそくを吹き消している',
  playground: '公園のすべり台で子供たちが遊んでいる',
  shelf: '店員が棚に商品を並べている',
  waiting: '店の人が料理をテーブルへ運んでいる',
  busstop: 'バス停でバスを待っている人がいる',
  vacuum: '女の人が掃除機をかけている',
  phone: '男の人が電話で話しながらメモを取っている',
  delivery: '配達の人がトラックから段ボール箱を降ろしている',
  atm: 'ATMの前に人が並んでいる',
  rain: '雨の中を傘をさして歩く人',
};

const REQUIRED_PARTS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];

function extractJsonBlock(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1].trim() : text.trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('Gemini response did not contain a valid JSON object.');
  }
  return JSON.parse(raw.slice(start, end + 1));
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function sanitizeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/<\s*(script|iframe|object|embed|form|link|meta)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|form|link|meta)\b[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

function stripTags(s) {
  return String(s || '').replace(/<[^>]+>/g, '').trim();
}

function pickNextArtKey(existingQuestions) {
  const recentArt = new Set(
    existingQuestions
      .filter((q) => q && q.part === 'P1' && q.art)
      .slice(-20)
      .map((q) => q.art)
  );
  const allKeys = Object.keys(ART_SCENES);
  const unused = allKeys.filter((k) => !recentArt.has(k));
  const pool = unused.length ? unused : allKeys;
  const idx = hashStr(new Date().toISOString().slice(0, 10)) % pool.length;
  return pool[idx];
}

function normalizeAndValidateQuestion(raw, stamp, chosenArt) {
  if (!raw || typeof raw !== 'object') return null;
  const part = String(raw.part || '').trim().toUpperCase();
  if (!REQUIRED_PARTS.includes(part)) return null;

  const lvl = ['n4', 'n3', 'n2'].includes(raw.lvl) ? raw.lvl : 'n3';
  if (!Array.isArray(raw.choices) || raw.choices.length !== 4) return null;
  const choices = raw.choices.map((c) => sanitizeHtml(c).trim());
  if (choices.some((c) => !stripTags(c))) return null;
  if (!Number.isInteger(raw.a) || raw.a < 0 || raw.a > 3) return null;

  const koChoices = Array.isArray(raw.ko_choices) && raw.ko_choices.length === 4
    ? raw.ko_choices.map((k) => String(k || '').trim())
    : null;

  const id = `ota-${stamp}-${part.toLowerCase()}`;
  const out = {
    id,
    part,
    lvl,
    tag: String(raw.tag || part).trim(),
    inst: sanitizeHtml(raw.inst || '').trim(),
    choices,
    a: raw.a,
    point: sanitizeHtml(raw.point || '').trim(),
    note: sanitizeHtml(raw.note || raw.tag || part).trim(),
    full: sanitizeHtml(raw.full || '').trim(),
    ko: sanitizeHtml(raw.ko || '').trim(),
  };

  if (!out.inst || !out.point || !out.full || !out.ko) return null;

  if (part === 'P1') {
    out.art = ART_SCENES[raw.art] ? raw.art : chosenArt;
  } else if (part === 'P2' || part === 'P3' || part === 'P4') {
    if (!raw.listen || !Array.isArray(raw.listen.lines) || raw.listen.lines.length === 0) return null;
    const lines = raw.listen.lines
      .filter((l) => l && stripTags(l.jp))
      .map((l) => ({
        sp: ['A', 'B', 'N'].includes(String(l.sp || '').toUpperCase()) ? String(l.sp).toUpperCase() : 'N',
        jp: sanitizeHtml(l.jp).trim(),
        ko: sanitizeHtml(l.ko || '').trim(),
      }));
    if (!lines.length) return null;
    out.listen = { lines };
    if (part === 'P3' || part === 'P4') {
      const qLine = sanitizeHtml(raw.listen.q || '').trim();
      if (!qLine) return null;
      out.listen.q = qLine;
    }
  } else if (part === 'P5') {
    if (!stripTags(raw.stem)) return null;
    out.stem = sanitizeHtml(raw.stem).trim();
  } else if (part === 'P6') {
    if (!stripTags(raw.stem)) return null;
    out.stem = sanitizeHtml(raw.stem).trim();
    out.seg = true;
  } else if (part === 'P7') {
    let stem = sanitizeHtml(raw.stem || '').trim();
    if (!stripTags(stem)) return null;
    if (!stem.includes('blank') && !stem.includes('（　）')) return null;
    if (stem.includes('（　）') && !stem.includes('class="blank"')) {
      stem = stem.replace('（　）', '<span class="blank">（　）</span>');
    }
    out.stem = stem;
  } else if (part === 'P8') {
    if (!stripTags(raw.passage) || !stripTags(raw.stem)) return null;
    out.passage = sanitizeHtml(raw.passage).trim();
    out.stem = sanitizeHtml(raw.stem).trim();
  }

  // Balance answer position across 0..3 for non-seg questions before audio generation
  if (!out.seg) {
    const targetPos = hashStr(`${id}#bal`) % 4;
    if (out.a !== targetPos) {
      const rightChoice = out.choices[out.a];
      const otherChoices = out.choices.filter((_, i) => i !== out.a);
      const nextChoices = [];
      let oi = 0;
      for (let i = 0; i < 4; i++) {
        nextChoices.push(i === targetPos ? rightChoice : otherChoices[oi++]);
      }
      out.choices = nextChoices;

      if (koChoices) {
        const rightKo = koChoices[out.a];
        const otherKo = koChoices.filter((_, i) => i !== out.a);
        const nextKo = [];
        let ki = 0;
        for (let i = 0; i < 4; i++) {
          nextKo.push(i === targetPos ? rightKo : otherKo[ki++]);
        }
        out._ko_choices = nextKo;
      }
      out.a = targetPos;
    } else if (koChoices) {
      out._ko_choices = koChoices;
    }
  }

  return out;
}

if (!API_KEY) {
  console.error('Missing GEMINI_API_KEY environment variable.');
  process.exit(1);
}

const rawFeed = await fs.readFile(FEED_PATH, 'utf8');
const feed = JSON.parse(rawFeed);
if (!Array.isArray(feed.questions)) feed.questions = [];
if (!feed.cho_ko || typeof feed.cho_ko !== 'object') feed.cho_ko = {};
if (!Array.isArray(feed.changelog)) feed.changelog = [];

const today = new Date().toISOString().slice(0, 10);
const stamp = today.replace(/-/g, '');
const chosenArt = pickNextArtKey(feed.questions);
const recentNotes = feed.questions
  .slice(-24)
  .map((q) => `[${q.part}] ${q.note || q.tag}`)
  .join(', ');

const prompt = `당신은 JPT(일본어능력시험) 실전 문항 출제 에디터입니다.
한국인 학습자(목표: 620점~860점)를 위해 기존 주간 문제(${recentNotes || '없음'})와 겹치지 않는 **JPT 실전 8문항(Part 1~Part 8 각 1문항)**을 JSON으로 출제해 주세요.

이번 주 Part 1 그림 장면(반드시 이 장면과 일치하는 정답 1개 + 오답 3개를 작성):
- art: "${chosenArt}"
- 그림 묘사: "${ART_SCENES[chosenArt]}"

규칙:
1. 반드시 P1, P2, P3, P4, P5, P6, P7, P8 순서대로 각 1문항씩 총 8문항 생성하세요.
2. 난이도("lvl")는 "n4", "n3", "n2"를 고르게 섞어 출제하세요.
3. 모든 문항의 choices는 정확히 4개, a는 정답 인덱스(0~3 정수)입니다.
4. 해설("point") 작성 시 '1번이 정답'처럼 보기 번호를 쓰지 말고, 해당 일본어 표현 자체를 인용해 설명하세요.
5. 파트별 필수 형식:
   - P1: "art": "${chosenArt}", "inst": "写真を見て、それに合う説明として最もよいものを、1・2・3・4から一つ選びなさい。", "choices": 일본어 문장 4개, "ko_choices": 한국어 뜻 4개
   - P2: "inst": "質問を聞いて、それに対する返事として最もよいものを、1・2・3・4から一つ選びなさい。", "listen": { "lines": [{ "sp": "N", "jp": "질문 일본어", "ko": "한국어" }] }, "choices": 응답 4개, "ko_choices": 한국어 뜻 4개
   - P3: "inst": "会話を聞いて、質問に対する答えとして最もよいものを、1・2・3・4から一つ選びなさい。", "listen": { "lines": [{"sp":"A","jp":"...","ko":"..."},{"sp":"B","jp":"...","ko":"..."},{"sp":"A","jp":"...","ko":"..."},{"sp":"B","jp":"...","ko":"..."}], "q": "質問 일본어" }, "choices": 4개
   - P4: "inst": "話を聞いて、質問に対する答えとして最もよいものを、1・2・3・4から一つ選びなさい。", "listen": { "lines": [{"sp":"N","jp":"2~4문장 담화 일본어","ko":"한국어"}], "q": "質問 일본어" }, "choices": 4개
   - P5: "inst": 읽기/표기/어휘 지시문, "stem": 밑줄(<u>단어</u>) 포함 문장, "choices": 4개
   - P6: "inst": "下線部の中で、間違っているものを一つ選びなさい。", "seg": true, "stem": 일본어 전체 문장, "choices": 문장을 순서대로 4토막 낸 문자열 배열(그중 1개가 문법 오류), "a": 오류 토막 인덱스
   - P7: "inst": "（　）に入れるのに最もよいものを、1・2・3・4から一つ選びなさい。", "stem": "<span class=\"blank\">（　）</span>" 포함 문장, "choices": 4개
   - P8: "inst": "次の文章を読んで、質問に対する答えとして最もよいものを、1・2・3・4から一つ選びなさい。", "passage": "<span class=\"pt\">안내/メール 등</span>본문...", "stem": 질문 일본어, "choices": 4개
6. "full"에는 완성/정답 일본어 문장(필요 시 <ruby>漢字<rt>かんじ</rt></ruby>), "ko"에는 한국어 번역, "note"에는 핵심 정리 키워드를 넣으세요.

반드시 아래 JSON 스키마만 출력하세요:
{
  "summary": "이번 주 업데이트 한 줄 요약 (한국어)",
  "questions": [ ... 8문항 ... ]
}`;

const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
const res = await fetch(endpoint, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.65, responseMimeType: 'application/json' },
  }),
});

if (!res.ok) {
  throw new Error(`Gemini API failed: ${res.status} ${await res.text()}`);
}

const json = await res.json();
const parts = json?.candidates?.[0]?.content?.parts || [];
const text =
  parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('\n')
    .trim() ||
  parts.find((p) => typeof p.text === 'string')?.text ||
  '{}';

const parsed = extractJsonBlock(text);
if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
  throw new Error('Gemini returned no questions.');
}

const seenParts = new Set();
const candidates = [];
for (const rawQ of parsed.questions) {
  const q = normalizeAndValidateQuestion(rawQ, stamp, chosenArt);
  if (!q) continue;
  if (seenParts.has(q.part)) continue;
  seenParts.add(q.part);
  candidates.push(q);
}

if (candidates.length === 0) {
  throw new Error('No valid JPT questions passed validation.');
}

const listeningItems = candidates.filter((q) => ['P1', 'P2', 'P3', 'P4'].includes(q.part));
const audioReport = {};

if (listeningItems.length > 0) {
  await fs.mkdir(AUDIO_DIR, { recursive: true });
  const manifest = listeningItems.map((q) => {
    const filename = `ota-${stamp}-${q.part.toLowerCase()}.mp3`;
    return {
      id: q.id,
      part: q.part,
      filename,
      outputPath: path.join(AUDIO_DIR, filename),
      choices: q.choices,
      listen: q.listen || null,
    };
  });

  const manifestPath = path.join(os.tmpdir(), `jpt-ota-audio-${stamp}.json`);
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  try {
    const stdout = execFileSync('python3', [path.join(ROOT, 'scripts/generate-ota-audio.py'), manifestPath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    Object.assign(audioReport, JSON.parse(stdout));
  } finally {
    await fs.rm(manifestPath, { force: true }).catch(() => {});
  }
}

const accepted = [];
for (const q of candidates) {
  const isListening = ['P1', 'P2', 'P3', 'P4'].includes(q.part);
  if (isListening) {
    const rep = audioReport[q.id];
    if (!rep || !rep.ok) {
      console.warn(`Dropping ${q.id} (${q.part}) because audio generation failed: ${rep?.error || 'unknown'}`);
      continue;
    }
    const filename = `ota-${stamp}-${q.part.toLowerCase()}.mp3`;
    q.audioUrl = `${RAW_AUDIO_BASE}/${filename}`;
  }

  if ((q.part === 'P1' || q.part === 'P2') && Array.isArray(q._ko_choices)) {
    q.choices.forEach((jp, idx) => {
      const ko = q._ko_choices[idx];
      if (jp && ko) feed.cho_ko[jp] = ko;
    });
  }
  delete q._ko_choices;
  accepted.push(q);
}

if (accepted.length === 0) {
  throw new Error('No questions remained after validation and audio synthesis.');
}

const nextVersion = (Number.isInteger(feed.version) ? feed.version : parseInt(feed.version, 10) || 1) + 1;
for (const q of accepted) {
  const existingIdx = feed.questions.findIndex((x) => x && x.id === q.id);
  if (existingIdx >= 0) feed.questions[existingIdx] = q;
  else feed.questions.push(q);
}

feed.version = nextVersion;
feed.updatedAt = today;
feed.changelog = [
  {
    version: nextVersion,
    date: today,
    summary: parsed.summary || `청해·독해 신규 ${accepted.length}문항 추가`,
    added: accepted.map((q) => `${q.part} (${q.lvl.toUpperCase()} · ${q.tag})`),
  },
  ...feed.changelog.slice(0, 19),
];

await fs.writeFile(FEED_PATH, `${JSON.stringify(feed, null, 2)}\n`, 'utf8');
console.log(
  `Updated questions.json to v${nextVersion} (${today}): added ${accepted.length} questions [${accepted.map((q) => q.part).join(', ')}]`
);
