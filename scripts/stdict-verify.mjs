// 표준국어대사전 Open API로 묶음의 문제를 검증한다. 검사한 문항은 이력(ledger)에 남겨, 내용이 바뀌지 않은 문항은 다시 검사하지 않는다.
//
//   node scripts/stdict-verify.mjs run [--pack assets/pack.json] [--types meaning,chosung,...] [--limit N]
//   node scripts/stdict-verify.mjs report
//
// 키: 환경 변수 STDICT_API_KEY 또는 웹 저장소 config/.env.local. 키는 출력·저장하지 않는다.
// 조회 캐시(.stdict-cache.json, 커밋 안 함)는 같은 낱말을 API에 두 번 묻지 않게 한다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cleanToken, stripParticle } from './spacing-worklist.mjs';

export const CHECK_VERSION = 11;

// ── 순수 함수 ──
export const normWord = w => String(w ?? '').replace(/[\^\-ㆍ]/g, '').replace(/\s+/g, ' ').trim().replace(/[.,!?…]+$/, '');
const bigrams = s => { const t = s.replace(/[^가-힣a-z0-9]/gi, ''); const out = []; for(let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2)); return out; };
export function similarity(a, b){
  const x = bigrams(a), y = bigrams(b);
  if(!x.length || !y.length) return 0;
  const pool = [...y]; let hit = 0;
  for(const g of x){ const i = pool.indexOf(g); if(i >= 0){ hit++; pool.splice(i, 1); } }
  return (2 * hit) / (x.length + y.length);
}
// 표제어 뜻이 "→ 설거지"처럼 다른 말로 보내기만 하면 비표준어로 본다
export const isReferral = def => /^\s*(→|‘[^’]+’의 비표준어|‘[^’]+’의 잘못)/.test(def ?? '');
export const realEntries = entries => entries.filter(e => e.senses.some(d => !isReferral(d)));

export function questionHash(q){
  const pick = { type: q.type, prompt: q.prompt, answer: q.answer, answers: q.answers, choices: q.choices };
  return crypto.createHash('sha256').update(JSON.stringify(pick)).digest('hex').slice(0, 12);
}

const SENSE_MIN = 0.15; // 원작 문제는 사전 뜻을 일부러 바꿔 쓴 것이 많아 낮게 둔다
const stripChosung = p => String(p).replace(/^[ㄱ-ㅎ\s]+—\s*/, '');
const meaningOf = q => (q.type === 'spelling' ? (/뜻:\s*(.+)$/m.exec(q.prompt)?.[1] ?? '') : stripChosung(q.prompt));

// dict: { entries(word) → Promise<[{ word, pos, senses: [definition...] }]> }
export async function checkQuestion(q, dict){
  const findings = [], words = [];
  const look = async w => { words.push(w); return dict.entries(w); };

  async function headword(answer, { meaning, inflected = false } = {}){
    // ‘내디디다(내딛다)’: 괄호 밖이 정답, 괄호 안은 다른 꼴
    const word = normWord(String(answer).replace(/\([^)]*\)/g, ''));
    let all = await look(word);
    // ‘곁불을’처럼 조사가 붙은 정답은 조사를 떼고도 찾는다
    if(!all.length && !word.includes(' ') && !word.endsWith('다') && stripParticle(word) !== word) all = await look(stripParticle(word));
    if(!all.length && word.includes(' ')){
      const ph = await phrase(word, dict, look);
      if(ph) all = [ph];
    }
    // 활용한 꼴(구시렁거렸다·뾰로통한): 끝 음절을 뗀 앞부분으로 시작하는 용언 표제어가 있으면 기본형이 있다고 본다
    if(!all.length && inflected && !word.includes(' ') && word.length >= 2 && dict.starts){
      const stem = word.slice(0, word.length >= 4 ? -2 : -1); // 구시렁거렸다 → 구시렁거, 새까만 → 새까
      const lemmas = (await dict.starts(stem)).filter(h => h.endsWith('다') && h.length <= word.length + 2);
      if(lemmas.length) return;
    }
    if(!all.length) return findings.push({ rule: 'not-headword', word, msg: `‘${word}’ 표제어 없음${word.includes(' ') ? '(관용구 목록에도 없음)' : ''}` });
    const real = realEntries(all);
    if(!real.length) return findings.push({ rule: 'nonstandard-answer', word, msg: `‘${word}’는 비표준어(${all[0].senses[0]})` });
    if(meaning){
      const best = Math.max(...real.flatMap(e => e.senses.map(d => similarity(meaning, d))));
      if(best < SENSE_MIN){
        const full = all[0].pos === '관용구' || all[0].pos === '속담' ? all[0].senses : await dict.senses?.(word);
        const best2 = full?.length ? Math.max(best, ...full.map(d => similarity(meaning, d))) : best;
        if(best2 < SENSE_MIN) findings.push({ rule: 'sense-mismatch', word, msg: `문제 뜻이 사전 뜻과 멀다(유사도 ${best2.toFixed(2)}): 사전 ‘${(full?.[0] ?? real[0].senses[0]).slice(0, 60)}’` });
      }
    }
  }

  switch(q.type){
    case 'meaning':
    case 'chosung':
      await headword(normWord(q.answer), { meaning: meaningOf(q) });
      break;
    case 'spelling': {
      // 활용한 꼴(구시렁거렸다)은 해설 머리의 기본형(‘구시렁거리다: 뜻’)으로 찾는다
      const lemma = /^([^:\s]+):/.exec(q.explain ?? '')?.[1];
      const base = lemma && normWord(lemma).replace(/\s/g, '') !== normWord(q.answer).replace(/\s/g, '') ? lemma : q.answer;
      await headword(normWord(base), { meaning: meaningOf(q) || undefined, inflected: true });
      for(const c of (q.choices ?? []).filter(c => c !== q.answer)){
        const cw = normWord(c);
        let real = realEntries(await look(cw));
        // 정답이 ‘명사 + 조사’(곁불을 → 곁불)일 때만 보기에서도 조사를 뗀다. ‘건들이다’의 ‘다’ 같은 어미는 떼지 않는다
        const ans = normWord(q.answer), ansBase = stripParticle(ans);
        if(!real.length && ansBase !== ans && !ans.endsWith('다') && realEntries(await look(ansBase)).length && stripParticle(cw) !== cw) real = realEntries(await look(stripParticle(cw)));
        if(real.length) findings.push({ rule: 'wrong-choice-is-word', word: c, msg: `오답 보기 ‘${c}’도 표준어 표제어(${real[0].pos}: ${real[0].senses[0].slice(0, 50)}) — 뜻 구별 문제인지 확인` });
      }
      break;
    }
    case 'proverb': {
      const full = normWord(String(q.prompt).replace(/○+/g, q.answer));
      const all = await look(full);
      if(!realEntries(all).length && !(await phrase(full, dict, look, [q.answer]))) findings.push({ rule: 'proverb-not-found', word: full, msg: `속담 ‘${full}’ 표제어 없음 — 표기나 빈칸 확인` });
      break;
    }
    case 'usage': {
      // 문제의 ‘낱말’(띄어쓰기 없는 것)만 본다. 예문 인용(‘…’)은 건너뛴다
      const target = [...String(q.prompt).matchAll(/‘([^’]+)’/g)].map(m => m[1]).find(t => !/\s/.test(t));
      if(target) await headword(normWord(target), { inflected: true });
      break;
    }
    case 'spacing':
      await checkSpacing(q.answers?.[0] ?? q.answer, look, findings);
      break;
  }
  return { findings, words: [...new Set(words)] };
}

// 관용구·속담은 검색에 따로 나오지 않고 본 낱말 항목의 relation_info에 ‘꽁무니(를) 빼다’처럼 들어 있다.
// 띄어 쓴 말의 낱말마다(조사를 떼고, 앞 네 개까지) 관련 항목을 보고 괄호를 넣거나 뺀 꼴로 맞춘다.
// ‘쐐기(를) 박다[치다]’: 괄호는 넣어도 빼도 되는 말, 대괄호는 바로 앞 말 대신 쓸 수 있는 말
// ‘호랑이[범]도’처럼 어절 가운데의 대괄호, ‘[깨더라도/깨도]’처럼 ‘/’로 나눈 여러 꼴도 펼친다
function tokenForms(tok){
  const m = /^([^[\]]*)((?:\[[^\]]*\])+)(.*)$/.exec(tok);
  if(!m) return [tok];
  const alts = [m[1], ...[...m[2].matchAll(/\[([^\]]*)\]/g)].flatMap(x => x[1].split('/'))];
  const rests = tokenForms(m[3]);
  return alts.flatMap(a => rests.map(r => a + r));
}
export function phraseForms(w){
  let forms = [''];
  for(const tok of normWord(w).split(' ')){
    const opts = tokenForms(tok).flatMap(a => [a.replace(/\(([^)]*)\)/g, '$1'), a.replace(/\([^)]*\)/g, '')]);
    forms = forms.flatMap(f => [...new Set(opts)].map(o => f + o)).slice(0, 256);
  }
  return [...new Set(forms.map(f => f.replace(/\s+/g, '')))];
}
async function phrase(text, dict, look, extra = []){
  if(!dict.relations) return null;
  const target = normWord(text).replace(/\s+/g, '');
  // ‘거북이’·‘호랑이’는 조사를 떼면 ‘거북’·‘호랑’이 되므로 뗀 꼴과 그대로인 꼴을 함께 보고, ‘죽었다’는 기본형 ‘죽다’도 본다
  const heads = [...new Set([...extra, ...text.split(/\s+/).slice(0, 4).flatMap(t => {
    const c = cleanToken(t);
    return [stripParticle(c), c, c.replace(/[었았였]다$/, '다')];
  })].filter(t => t.length >= 1))];
  for(const h of heads){

    for(const r of await dict.relations(h)) if(phraseForms(r.word).includes(target)) return { word: r.word, pos: r.type, senses: r.senses ?? [] };
  }
  return null;
}

const COPULA = ['이었다', '이지', '이다', '이고', '이니', '이라', '이야', '인데', '였다'];
const stripAll = t => { let s = stripParticle(t); const c = COPULA.find(e => s.length > e.length && s.endsWith(e)); return c ? s.slice(0, -c.length) : s; };
// ‘-하다’ 활용으로 볼 어절. ‘한’(관형사)·‘하루’·‘해소제’처럼 하·한·해로 시작하는 다른 말은 넣지 않는다
const HA = /^(하(다|고|게|지|는|니|면|여|자|며|던|기|겠|셨|시|세|십)|한다|한대|합니|합시|했|해(서|도|야|요|라|진|졌|봐|보|라고)?[.,!?]?$|할(수|까|게|래|지)?[.,!?]?$|함[.,!?]?$)/;

export async function checkSpacing(sentence, look, findings){
  const raw = String(sentence).split(/\s+/).filter(Boolean);
  const toks = raw.map(cleanToken);
  const found = async w => realEntries(await look(w))[0];
  for(let i = 1; i < toks.length; i++){
    const a = toks[i - 1], b = toks[i];
    if(!a || !b || /[.,!?…"”’]$/.test(raw[i - 1])) continue; // 문장·구 경계는 넘지 않는다
    const cands = new Set();
    const nounJoin = a + stripAll(b);
    if(nounJoin.length >= 3 && stripAll(b).length >= 1) cands.add(nounJoin);
    if(HA.test(b) && a.length >= 2 && stripAll(a) === a) cands.add(a + '하다'); // ‘일은 하지’처럼 조사가 붙은 말은 잇지 않는다
    const last = a.at(-1);
    if(a.length >= 2 && /[아어여워와해]$/.test(last) && b.length >= 2) cands.add(a + b[0] + '다');
    for(const w of cands){
      const e = await found(w);
      if(e){ findings.push({ rule: 'split-word', word: `${raw[i - 1]} ${raw[i]}`, msg: `‘${raw[i - 1]} ${raw[i]}’ — 사전에 ‘${normWord(e.word)}’(${e.pos}: ${e.senses[0].slice(0, 40)}). 뜻이 맞으면 붙여야 함` }); break; }
    }
  }
  // 아주 긴 어절: 앞부분 표제어로 덮고 남는 뒷부분이 4음절 넘으면 띄어쓰기 빠짐 의심
  for(let i = 0; i < toks.length; i++){
    const t = stripParticle(toks[i]);
    if(t.length < 7) continue;
    let covered = 0;
    for(let n = t.length; n >= 2 && !covered; n--){
      if(await found(t.slice(0, n)) || await found(t.slice(0, n) + '다')) covered = n;
    }
    if(t.length - covered >= 4) findings.push({ rule: 'long-token', word: raw[i], msg: `‘${raw[i]}’ — 앞 ${covered}음절만 표제어로 확인됨. 띄어쓰기 빠짐 의심` });
  }
}

// ── 사전 접근(캐시 + API) ──
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.stdict-cache.json');
const OUT_DIR = path.join(ROOT, 'docs/content/stdict-verify');
const LEDGER = path.join(OUT_DIR, 'ledger.json');
const REPORT = path.join(OUT_DIR, 'report.md');

function readKey(){
  if(process.env.STDICT_API_KEY) return process.env.STDICT_API_KEY;
  try {
    const m = fs.readFileSync(path.join(ROOT, '../woorimal_contest/config/.env.local'), 'utf8').match(/^\s*STDICT_API_KEY\s*=\s*(.+?)\s*$/m);
    if(m) return m[1].replace(/^["']|["']$/g, '');
  } catch {}
  return null;
}

export function makeApiDict({ key, cache = {}, fetchImpl = globalThis.fetch, onCall = () => {} }){
  const get = async (url, tries = 3) => {
    for(let i = 0; ; i++){
      try { onCall(); const r = await fetchImpl(url); if(r.ok) return await r.text(); throw new Error(`HTTP ${r.status}`); }
      catch(e){ if(i >= tries - 1) throw new Error(String(e.message).replaceAll(key, '***')); await new Promise(r => setTimeout(r, 1000 * (i + 1))); }
    }
  };
  return {
    cache,
    async entries(word){
      const k = 'e:' + word;
      if(cache[k]) return cache[k];
      const txt = await get('https://stdict.korean.go.kr/api/search.do?' + new URLSearchParams({ key, q: word, req_type: 'json', advanced: 'y', method: 'exact', num: '100' }));
      let d = null; try { d = txt.trim() ? JSON.parse(txt) : null; } catch {}
      if(d?.error) throw new Error(`API 오류: ${d.error.message ?? d.error.error_code}`);
      const items = [].concat(d?.channel?.item ?? []).filter(it => normWord(it.word) === word);
      const out = items.map(it => ({ word: it.word, pos: it.pos, code: it.target_code, senses: [].concat(it.sense ?? []).map(s => s.definition).filter(Boolean) }));
      cache[k] = out;
      return out;
    },
    // 앞부분이 같은 표제어(비표준어 보내기 제외)
    async starts(prefix){
      const k = 'p:' + prefix;
      if(cache[k]) return cache[k];
      const txt = await get('https://stdict.korean.go.kr/api/search.do?' + new URLSearchParams({ key, q: prefix, req_type: 'json', advanced: 'y', method: 'start', num: '100' }));
      let d = null; try { d = txt.trim() ? JSON.parse(txt) : null; } catch {}
      const out = [...new Set([].concat(d?.channel?.item ?? []).filter(it => [].concat(it.sense ?? []).some(x => !isReferral(x.definition))).map(it => normWord(it.word)))];
      cache[k] = out;
      return out;
    },
    // 본 낱말 항목에 딸린 관용구·속담(relation_info). 뜻은 연결된 항목을 상세 조회해 받는다.
    async relations(word){
      const k = 'r:' + word;
      if(cache[k]) return cache[k];
      const out = [];
      for(const e of await this.entries(word)){
        if(!e.code) continue;
        const xml = await get('https://stdict.korean.go.kr/api/view.do?' + new URLSearchParams({ key, q: e.code, req_type: 'xml', method: 'target_code' }));
        for(const m of xml.matchAll(/<relation_info>([\s\S]*?)<\/relation_info>/g)){
          const type = /<type>\s*([^<]*?)\s*<\/type>/.exec(m[1])?.[1];
          if(type !== '관용구' && type !== '속담') continue;
          const w = /<word>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/word>/.exec(m[1])?.[1]?.trim();
          const code = /<link_target_code>\s*(\d+)/.exec(m[1])?.[1];
          if(w) out.push({ word: w, type, code });
        }
      }
      for(const r of out){
        if(!r.code) continue;
        const xml = await get('https://stdict.korean.go.kr/api/view.do?' + new URLSearchParams({ key, q: r.code, req_type: 'xml', method: 'target_code' }));
        r.senses = [...xml.matchAll(/<definition><!\[CDATA\[([\s\S]*?)\]\]><\/definition>/g)].map(x => x[1].trim());
      }
      cache[k] = out;
      return out;
    },
    // 동형어마다 모든 뜻(상세 조회는 XML로만 답한다)
    async senses(word){
      const k = 's:' + word;
      if(cache[k]) return cache[k];
      const out = [];
      for(const e of realEntries(await this.entries(word))){
        if(!e.code) continue;
        const xml = await get('https://stdict.korean.go.kr/api/view.do?' + new URLSearchParams({ key, q: e.code, req_type: 'xml', method: 'target_code' }));
        out.push(...[...xml.matchAll(/<definition><!\[CDATA\[([\s\S]*?)\]\]><\/definition>/g)].map(m => m[1].trim()));
      }
      cache[k] = out;
      return out;
    }
  };
}

const readJson = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };
const writeJson = (f, data) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(data, null, 1) + '\n'); };

// 이력에서 다시 검사할 필요가 없는 문항: 같은 해시·같은 검사 판
export const needsCheck = (q, ledger) => { const e = ledger.checks[q.key]; return !e || e.hash !== questionHash(q) || e.v !== CHECK_VERSION; };

export function renderReport(ledger, packVersion){
  const rows = Object.entries(ledger.checks);
  const flagged = rows.filter(([, e]) => e.findings?.length);
  const byRule = {};
  for(const [k, e] of flagged) for(const f of e.findings) (byRule[f.rule] ??= []).push([k, f, e]);
  const count = (pred) => rows.filter(([, e]) => pred(e)).length;
  const lines = [
    '# 표준국어대사전 문제 검증 결과', '',
    `검사 판 ${CHECK_VERSION} · 마지막 묶음 \`${packVersion ?? ledger.pack ?? '?'}\` · 검사한 문항 ${rows.length}개 · 지적 있음 ${flagged.length}개 · 결정 기록 ${count(e => e.decision)}개`, '',
    '`ledger.json`의 `decision`에 판정(`ok`·`fixed`·`todo`)과 근거를 적으면 다음 보고서에 함께 나온다. 문항 내용이 바뀌면 다시 검사한다.', ''
  ];
  const TITLE = { 'not-headword': '정답이 표제어에 없음', 'nonstandard-answer': '정답이 비표준어', 'sense-mismatch': '문제 뜻과 사전 뜻이 멂',
    'wrong-choice-is-word': '맞춤법 오답 보기도 표준어', 'proverb-not-found': '속담이 사전에 없음', 'split-word': '띄어쓰기: 사전에 한 단어', 'long-token': '띄어쓰기: 긴 어절' };
  for(const rule of Object.keys(TITLE).filter(r => byRule[r])){
    lines.push(`## ${TITLE[rule]} (${byRule[rule].length})`, '', '| 문항 | 내용 | 결정 |', '| --- | --- | --- |');
    for(const [k, f, e] of byRule[rule]) lines.push(`| ${k} | ${f.msg.replace(/\|/g, '/')} | ${e.decision ? `${e.decision.status}${e.decision.note ? ': ' + e.decision.note.replace(/\|/g, '/') : ''}` : ''} |`);
    lines.push('');
  }
  return lines.join('\n');
}

async function main(argv){
  const [cmd, ...rest] = argv;
  const opt = n => { const i = rest.indexOf(n); return i >= 0 ? rest[i + 1] : undefined; };
  const ledger = readJson(LEDGER, { checks: {} });
  if(cmd === 'report'){ fs.writeFileSync(REPORT, renderReport(ledger) + '\n'); console.log(path.relative(ROOT, REPORT)); return; }
  if(cmd !== 'run'){ console.log('사용법: run [--pack 파일] [--types meaning,chosung,spelling,proverb,usage,spacing] [--limit N] | report'); return; }
  const key = readKey();
  if(!key) throw new Error('STDICT_API_KEY가 없다(환경 변수 또는 ../woorimal_contest/config/.env.local)');
  const pack = readJson(path.resolve(opt('--pack') ?? path.join(ROOT, 'assets/pack.json')));
  const types = new Set((opt('--types') ?? 'meaning,chosung,spelling,proverb,usage,spacing').split(','));
  const todo = pack.questions.filter(q => types.has(q.type) && needsCheck(q, ledger)).slice(0, Number(opt('--limit') ?? Infinity));
  const cache = readJson(CACHE, {});
  let calls = 0;
  const dict = makeApiDict({ key, cache, onCall: () => calls++ });
  console.log(`묶음 ${pack.version}: 검사할 문항 ${todo.length}개(이력에 있어 건너뜀 ${pack.questions.filter(q => types.has(q.type)).length - todo.length}개)`);
  const today = new Date().toISOString().slice(0, 10);
  const save = () => { ledger.pack = pack.version; ledger.updated = today; writeJson(LEDGER, ledger); fs.writeFileSync(CACHE, JSON.stringify(cache)); };
  let done = 0;
  const POOL = 3;
  let next = 0;
  async function worker(){
    while(next < todo.length){
      const q = todo[next++];
      const { findings } = await checkQuestion(q, dict);
      const prev = ledger.checks[q.key];
      ledger.checks[q.key] = { hash: questionHash(q), v: CHECK_VERSION, at: today, ...(findings.length ? { findings } : {}), ...(prev?.decision && prev.hash === questionHash(q) ? { decision: prev.decision } : {}) };
      if(++done % 200 === 0){ save(); console.log(`${done}/${todo.length} · API ${calls}회`); }
    }
  }
  try { await Promise.all(Array.from({ length: POOL }, worker)); }
  finally { save(); fs.writeFileSync(REPORT, renderReport(ledger, pack.version) + '\n'); }
  const flagged = todo.filter(q => ledger.checks[q.key]?.findings?.length).length;
  console.log(`끝: ${done}문항 검사, 지적 ${flagged}문항, API ${calls}회 → ${path.relative(ROOT, REPORT)}`);
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)){
  main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
}
