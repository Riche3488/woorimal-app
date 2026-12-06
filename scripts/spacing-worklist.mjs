// 띄어쓰기 해설 작업 목록: 해설 없는 문항을 규칙 후보와 함께 묶음(batch)으로 나누고,
// 검수(reviewed: true)한 해설만 웹 저장소 원본에 넣는다. 문제 원본은 웹 저장소에 있고 이 저장소는 작업 목록만 둔다.
//
//   node scripts/spacing-worklist.mjs build [--web ../woorimal_contest] [--size 50] [--force]
//   node scripts/spacing-worklist.mjs status
//   node scripts/spacing-worklist.mjs apply docs/content/spacing-batches/batch-01.json [--web ...] [--write]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ── 규칙 후보(한글 맞춤법 제5장). 문장만 보고 기계로 짚는 '후보'일 뿐 판정이 아니다. ──
export const RULES = {
  'dependent-noun': '의존 명사 띄움(제42항)',
  'time-man': '시간 경과 ‘만’(의존 명사) 띄움',
  'ending': '어미(-는데·-ㄴ지·-ㄴ바·-듯)는 붙임 — 의존 명사와 구별',
  'unit': '단위 명사 띄움(제43항)',
  'number': '수는 만 단위로 띄움(제44항)',
  'connector': '겸·내지·대·및·등 띄움(제45항)',
  'single-seq': '단음절 단어 연속 붙여 쓰기 허용(제46항)',
  'auxiliary': '보조 용언 띄움 원칙·붙임 허용(제47항)',
  'aux-adj': '듯하다·만하다·척하다 따위(제47항)',
  'suffix': '접미사(-쯤·-째·-씩 따위) 붙임',
  'particle': '조사 붙임(제41항) — 밖에·만큼·대로·뿐·같이',
  'title': '성명 뒤 호칭·관직명 띄움(제48항)',
  'dictionary': '사전에 오른 낱말(한 단어면 붙임)'
};
const ORDER = Object.keys(RULES);

const PARTICLES = ['으로부터', '에게서', '으로는', '이라도', '이라고', '에서는', '으로', '에서', '에게', '까지', '부터', '마저', '조차', '처럼', '보다',
  '밖에', '만큼', '대로', '마다', '라도', '라고', '이나', '에는', '에도', '께서', '은', '는', '이', '가', '을', '를', '에', '께', '의', '도', '만', '로',
  '와', '과', '나', '랑', '요', '다'].sort((a, b) => b.length - a.length);
const DEP_NOUNS = ['때문', '따름', '나름', '무렵', '만큼', '대로', '듯이', '것', '거', '수', '데', '지', '채', '바', '뿐', '듯', '터', '줄', '척', '체', '양',
  '리', '겸', '적', '김', '탓', '차', '녘', '뻔', '법'];
const NUMERALS = new Set(['한', '두', '세', '석', '서', '네', '넉', '너', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '스무', '스물', '서른', '마흔', '쉰', '몇',
  '몇몇', '여러', '한두', '두세', '서너', '너덧', '네댓', '대여섯', '수십', '수백', '수천', '수만', '열두', '열한', '백', '천', '만']);
const UNITS = ['킬로미터', '켤레', '그릇', '봉지', '자루', '마리', '시간', '가지', '차례', '군데', '송이', '마디', '걸음', '개월', '번', '개', '살', '명', '원', '년',
  '대', '발', '리', '치', '통', '판', '장', '권', '시', '분', '초', '달', '주', '벌', '잔', '병', '층', '편', '쪽', '줄', '해', '날', '알', '근', '평', '톨', '척'];
const CONNECTORS = new Set(['겸', '내지', '및', '대', '등', '등등', '또는']);
const AUX_HEADS = ['버리', '버렸', '버린', '버릴', '드리', '드렸', '보', '봐', '봤', '본', '볼', '주', '줘', '줬', '준', '줄', '놓', '놔', '놨', '둬', '두', '뒀',
  '둔', '있', '계시', '계셨', '대', '댔', '내', '냈', '가', '갔', '간', '갈', '오', '왔', '온', '올', '싶'];
const AUX_ADJ = ['듯하', '듯싶', '듯해', '만하', '만해', '척하', '척해', '체하', '체해', '뻔하', '뻔했', '뻔해', '법하', '성싶'];
const SUFFIXES = ['투성이', '가량', '짜리', '어치', '끼리', '쯤', '째', '씩'];
const TITLES = new Set(['씨', '군', '양', '옹', '선생', '님']);

const HANGUL = /^[가-힣]$/;
const finalOf = ch => (HANGUL.test(ch) ? (ch.charCodeAt(0) - 0xac00) % 28 : -1);
const vowelOf = ch => (HANGUL.test(ch) ? Math.floor(((ch.charCodeAt(0) - 0xac00) % 588) / 28) : -1);
const FINAL_N = 4, FINAL_L = 8;
// ㅏ ㅐ ㅓ ㅕ ㅘ ㅙ ㅝ: '-아/-어' 꼴(줄어든 꼴 포함)로 끝나는 받침 없는 음절
const A_EO_VOWELS = new Set([0, 1, 4, 6, 9, 10, 14]);

export const cleanToken = t => t.replace(/[^가-힣0-9]/g, '');
export function stripParticle(t){
  for(let i = 0; i < 2; i++){
    const p = PARTICLES.find(p => t.length > p.length && t.endsWith(p));
    if(!p) break;
    t = t.slice(0, -p.length);
  }
  return t;
}
const isRest = rest => rest === '' || stripParticle('X' + rest) === 'X' || /^(이다|이었|이라|이지|이니|이고|이야|였|이)/.test(rest);
const modifierEnd = t => { const last = t.at(-1); return finalOf(last) === FINAL_N || finalOf(last) === FINAL_L || last === '던'; };
const isNumeral = t => NUMERALS.has(t) || /^[0-9]+$/.test(t);

// 사전 낱말: dict.json 표제어 + words.json 낱말. 용언은 '다'를 뗀 줄기로 앞부분을 맞춘다(불규칙 활용은 놓친다).
export function makeLexicon(words = []){
  const nouns = new Set(), stems = new Map();
  for(const w of words){
    if(!w || w.length < 2) continue;
    if(w.endsWith('다') && w.length >= 3){
      const stem = w.slice(0, -1);
      if(!stems.has(stem[0])) stems.set(stem[0], []);
      stems.get(stem[0]).push({ word: w, stem });
    } else nouns.add(w);
  }
  // 명사 + 조사, 명사 + '하다·되다·스럽다' 활용(새출발한, 웬일로)까지 앞부분으로 맞춘다
  const DERIV = /^(하|한|할|해|했|함|히|된|되|돼|됐|될|스러|스럽|스레)/;
  return {
    noun: t => {
      if(nouns.has(t)) return t;
      for(let n = t.length - 1; n >= 2; n--){
        const head = t.slice(0, n), rest = t.slice(n);
        if(nouns.has(head) && (DERIV.test(rest) || isRest(rest))) return head;
      }
      return null;
    },
    verb: t => (stems.get(t[0]) ?? []).filter(s => s.stem.length >= 2 && t.startsWith(s.stem)).sort((a, b) => b.stem.length - a.stem.length)[0]?.word ?? null
  };
}

export function detectTags(answer, lexicon = makeLexicon()){
  const raw = answer.split(/\s+/).filter(Boolean);
  const toks = raw.map(cleanToken);
  const found = new Map();
  const add = (tag, word) => { if(!found.has(tag)) found.set(tag, new Set()); found.get(tag).add(word); };
  const flags = [];

  toks.forEach((t, i) => {
    const prev = toks[i - 1] ?? '';
    const pair = `${raw[i - 1] ?? ''} ${raw[i]}`.trim();
    if(!t) return;
    // 의존 명사: 관형형(-ㄴ/-ㄹ/-던) 뒤에 따로 선 것
    const dn = DEP_NOUNS.find(d => t.startsWith(d) && isRest(t.slice(d.length)));
    if(dn && prev && modifierEnd(prev)) add('dependent-noun', pair);
    // 시간 경과 '만': 사흘 만에, 십 년 만이다
    if(/^만(에|이|의|이다|이야)?$/.test(t) && prev && !(t === '만' && /^(일|이|삼|사|오|육|칠|팔|구|십|백|천)+/.test(toks[i + 1] ?? ''))) add('time-man', pair);
    // 단위 명사·수
    const unit = UNITS.find(u => t.startsWith(u) && isRest(t.slice(u.length)));
    if(unit && isNumeral(prev)) add('unit', pair);
    if(/^[0-9]+[가-힣]/.test(t) && UNITS.some(u => t.replace(/^[0-9]+/, '').startsWith(u))) add('unit', raw[i]);
    const numCore = stripParticle(t);
    if(/^(일|이|삼|사|오|육|칠|팔|구|십|백|천|만|억|조)+$/.test(numCore) && numCore.length >= 2 && /[만억조]/.test(numCore)) add('number', raw[i]);
    if(t === '만' && /^(일|이|삼|사|오|육|칠|팔|구|십|백|천)+/.test(toks[i + 1] ?? '')) add('number', `${raw[i]} ${raw[i + 1]}`);
    if(CONNECTORS.has(t)) add('connector', pair);
    if(TITLES.has(stripParticle(t)) && prev.length >= 2 && prev.length <= 4) add('title', pair);
    // 보조 용언: '-아/-어' 꼴이나 '-고' 뒤에 따로 선 보조 용언
    const last = prev.at(-1);
    const aEo = last && (finalOf(last) === 0 && A_EO_VOWELS.has(vowelOf(last)) || ['여', '해', '워', '와'].includes(last));
    if(aEo && prev.length >= 2 && AUX_HEADS.some(h => t.startsWith(h))) add('auxiliary', pair);
    if(last === '고' && /^(있|싶|계시|계셨|말|나서|나니|나면)/.test(t)) add('auxiliary', pair);
    // 듯하다·만하다 따위(따로 또는 붙여서)
    if(AUX_ADJ.some(a => t.startsWith(a)) && prev) add('aux-adj', pair);
    else if(AUX_ADJ.some(a => t.indexOf(a) > 0)) add('aux-adj', raw[i]);
    // 어미: -는데 / -ㄴ지·-ㄹ지 / -ㄴ바 / 붙은 '-듯'
    const core = stripParticle(t);
    if(/(는데|던데)$/.test(core) || core.length >= 2 && core.endsWith('데') && finalOf(core.at(-2)) === FINAL_N) add('ending', raw[i]);
    if(/(는지|던지)$/.test(t) || t.length >= 2 && t.endsWith('지') && [FINAL_N, FINAL_L].includes(finalOf(t.at(-2))) && !dn) add('ending', raw[i]);
    if(/(는바|한바|은바)$/.test(t)) add('ending', raw[i]);
    if(/[가-힣]듯(이)?$/.test(t) && t.length >= 2) add('ending', raw[i]);
    // 접미사
    const sfx = SUFFIXES.find(s => core.endsWith(s) && core.length > s.length) ?? SUFFIXES.find(s => t.endsWith(s) && t.length > s.length);
    if(sfx) add('suffix', raw[i]);
    // 조사로 쓰여 붙는 말
    if(/(밖에|만큼|대로|뿐|같이)(이다|이야|이었|은|는|도|이)?$/.test(t) && t.length >= 3 && !dn) add('particle', raw[i]);
    // 단음절 단어 연속: 좀 더, 그 때
    if(t.length === 1 && prev.length === 1 && i > 0 && !dn && !DEP_NOUNS.includes(prev)) add('single-seq', pair);
    // 사전 낱말(두 음절 이상)
    const hit = lexicon.noun(core) ?? lexicon.noun(t) ?? (core.length >= 2 ? lexicon.verb(t) : null);
    if(hit && hit.replace(/다$/, '').length >= 2) add('dictionary', hit);
    // 띄어 쓴 두 어절이 사전에 한 단어로 있음 → 정답 문장 확인
    if(prev){
      const joined = prev + t, joinedCore = prev + core;
      const w = lexicon.noun(joinedCore) ?? lexicon.verb(joined);
      if(w && w.replace(/다$/, '').length > prev.length && w.replace(/다$/, '').length >= 3) flags.push(`split-word: ‘${pair}’ — 사전에 ‘${w}’(한 단어)`);
    }
    if(t.length >= 8) flags.push(`long-token: ‘${raw[i]}’ — 띄어쓰기 빠짐 의심`);
  });

  const tags = ORDER.filter(tag => found.has(tag)).map(tag => ({ tag, words: [...found.get(tag)].slice(0, 6) }));
  const allowed = tags.filter(t => ['auxiliary', 'aux-adj', 'single-seq'].includes(t.tag)).map(t => t.tag);
  if(allowed.length) flags.push(`allowed-variant: ${allowed.join(', ')} — 붙여 쓰기도 허용되는 자리면 answers에 더할지 검토`);
  if(answer.length > 60) flags.push('long-item: 문장이 길다 — 핵심 함정 2~3곳만 설명');
  return { tags, flags };
}

// ── 작업 목록 ──
export function missingItems({ adapted = [], blog = [] }){
  const pick = (file, items) => items.filter(x => !String(x.explain ?? '').trim()).map(x => ({ file, id: String(x.id), answers: x.answers }));
  return [...pick('adapted', adapted), ...pick('blog', blog)];
}

// assign: 키 → 이미 배정된 묶음 번호. 다시 만들어도 검수 중인 묶음 경계를 그대로 두고, 새 문항만 마지막 묶음 뒤에 채운다.
export function buildBatches(missing, { lexicon, drafts = new Map(), size = 50, assign = new Map() } = {}){
  const rows = missing.map(m => {
    const key = `spacing:${m.id}`;
    const { tags, flags } = detectTags(m.answers[0], lexicon);
    const draft = drafts.get(key);
    return {
      key, file: m.file, id: m.id, answers: m.answers,
      primary: tags.find(t => t.tag !== 'dictionary')?.tag ?? (tags.length ? 'dictionary' : 'manual'),
      tags, flags,
      explain: draft?.explain ?? '', addAnswers: draft?.addAnswers ?? [], reviewed: draft?.reviewed === true, note: draft?.note ?? ''
    };
  });
  // 초안이 있는 문항이 첫 묶음, 그다음 짧은 adapted, 긴 blog. 같은 무리 안에서는 규칙 후보끼리 모아 설명문을 다시 쓰기 쉽게 한다.
  const group = r => (r.explain ? 0 : r.file === 'adapted' ? 1 : 2);
  const rank = r => (r.primary === 'manual' ? ORDER.length + 1 : ORDER.indexOf(r.primary));
  rows.sort((a, b) => group(a) - group(b) || rank(a) - rank(b) || a.id.localeCompare(b.id, 'en', { numeric: true }));
  const batches = [];
  for(const r of rows.filter(r => assign.has(r.key))){
    const n = assign.get(r.key) - 1;
    while(batches.length <= n) batches.push([]);
    batches[n].push(r);
  }
  for(const r of rows.filter(r => !assign.has(r.key))){
    if(!batches.length || batches.at(-1).length >= size) batches.push([]);
    batches.at(-1).push(r);
  }
  return batches.filter(b => b.length);
}

// 다시 만들 때 옮길 사람의 작업: 해설·더할 정답·검수 표시·메모 중 하나라도 있는 문항
export function carryOver(rows){
  return new Map(rows.filter(r => String(r.explain ?? '').trim() || r.addAnswers?.length || r.reviewed || String(r.note ?? '').trim()).map(r => [r.key, r]));
}

// 검수한 해설만 원본 문항에 넣는다. 이미 다른 해설이 있으면 덮지 않고 충돌로 알린다.
export function applyReviewed(rows, sources){
  const report = { applied: [], skipped: [], conflicts: [], missing: [] };
  const index = { adapted: new Map(sources.adapted.map(x => [String(x.id), x])), blog: new Map(sources.blog.map(x => [String(x.id), x])) };
  for(const row of rows){
    const explain = String(row.explain ?? '').trim();
    if(row.reviewed !== true || !explain){ report.skipped.push(row.key); continue; }
    const target = index[row.file]?.get(row.id);
    if(!target){ report.missing.push(row.key); continue; }
    if(JSON.stringify(target.answers) !== JSON.stringify(row.answers)){ report.conflicts.push(`${row.key}: 원본 정답이 작업 목록과 다름`); continue; }
    const current = String(target.explain ?? '').trim();
    if(current && current !== explain){ report.conflicts.push(`${row.key}: 원본에 다른 해설이 있음`); continue; }
    // 붙여 써도 허용되는 꼴 등 더할 정답: 글자는 같고 띄어쓰기만 달라야 한다
    const syllables = s => s.normalize('NFC').replace(/\s+/g, '');
    const extra = (row.addAnswers ?? []).map(a => String(a).trim()).filter(a => a && !target.answers.includes(a));
    const bad = extra.filter(a => syllables(a) !== syllables(target.answers[0]));
    if(bad.length){ report.conflicts.push(`${row.key}: 더할 정답의 글자가 원래 정답과 다름(${bad.join(' / ')})`); continue; }
    if(current === explain && !extra.length){ report.skipped.push(row.key); continue; }
    target.explain = explain;
    target.answers.push(...extra);
    report.applied.push(row.key);
  }
  return report;
}

// ── 명령 ──
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BATCH_DIR = path.join(ROOT, 'docs/content/spacing-batches');
const PILOT = path.join(ROOT, 'docs/content/spacing-review-pilot.json');

function readJson(file){ return JSON.parse(fs.readFileSync(file, 'utf8')); }
// 웹 원본의 모양(들여쓰기 1칸, 줄바꿈 문자, 끝 줄바꿈)을 지켜 diff를 해설 줄로만 남긴다.
function writeLike(file, data){
  const before = fs.readFileSync(file, 'utf8');
  const eol = before.includes('\r\n') ? '\r\n' : '\n';
  let text = JSON.stringify(data, null, 1).replace(/\n/g, eol);
  if(/\r?\n$/.test(before)) text += eol;
  fs.writeFileSync(file, text);
}
function webSources(web){
  const files = { adapted: path.join(web, 'data/app-adapted/spacing.json'), blog: path.join(web, 'data/questions/spacing.json') };
  const adaptedDoc = readJson(files.adapted), blog = readJson(files.blog);
  return { files, adaptedDoc, adapted: adaptedDoc.items, blog };
}
function webLexicon(web){
  const dict = Object.keys(readJson(path.join(web, 'data/app-adapted/dict.json')).words);
  const words = readJson(path.join(web, 'data/words.json'));
  return makeLexicon([...dict, ...(Array.isArray(words) ? words : words.words ?? []).map(w => w.word)]);
}
function batchFiles(){ return fs.existsSync(BATCH_DIR) ? fs.readdirSync(BATCH_DIR).filter(f => /^batch-\d+\.json$/.test(f)).sort() : []; }

function main(argv){
  const [cmd, ...rest] = argv;
  const opt = name => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
  const web = path.resolve(ROOT, opt('--web') ?? '../woorimal_contest');
  if(cmd === 'build'){
    if(batchFiles().length && !rest.includes('--force')) throw new Error(`이미 묶음이 있다(${BATCH_DIR}). 작업 중인 해설을 덮지 않으려고 멈춘다. 다시 만들려면 --force`);
    const src = webSources(web);
    const drafts = new Map();
    if(fs.existsSync(PILOT)) for(const it of readJson(PILOT).items ?? []) drafts.set(it.key, it);
    for(const [k, r] of carryOver(batchFiles().flatMap(f => readJson(path.join(BATCH_DIR, f)).items))) drafts.set(k, r);
    const meta = new Map(batchFiles().map(f => { const b = readJson(path.join(BATCH_DIR, f)); return [b.batch, b]; }));
    const assign = new Map([...meta.values()].flatMap(b => b.items.map(r => [r.key, b.batch])));
    const batches = buildBatches(missingItems(src), { lexicon: webLexicon(web), drafts, assign, size: Number(opt('--size') ?? 50) });
    fs.mkdirSync(BATCH_DIR, { recursive: true });
    for(const f of batchFiles()) fs.rmSync(path.join(BATCH_DIR, f));
    batches.forEach((items, i) => {
      const name = `batch-${String(i + 1).padStart(2, '0')}.json`;
      fs.writeFileSync(path.join(BATCH_DIR, name), JSON.stringify({ batch: i + 1, status: meta.get(i + 1)?.status ?? 'todo', reviewer: meta.get(i + 1)?.reviewer ?? '', reviewMinutes: meta.get(i + 1)?.reviewMinutes ?? null, items }, null, 1) + '\n');
    });
    console.log(`${batches.length}개 묶음, ${batches.flat().length}문항 → ${path.relative(ROOT, BATCH_DIR)}`);
    return;
  }
  if(cmd === 'status'){
    let total = 0, drafted = 0, reviewed = 0;
    for(const f of batchFiles()){
      const b = readJson(path.join(BATCH_DIR, f));
      const d = b.items.filter(r => r.explain).length, r = b.items.filter(r => r.reviewed).length;
      total += b.items.length; drafted += d; reviewed += r;
      console.log(`${f}  ${b.status.padEnd(9)} 초안 ${d}/${b.items.length} · 검수 ${r}${b.reviewMinutes ? ` · ${b.reviewMinutes}분` : ''}`);
    }
    console.log(`합계 ${total}문항 · 초안 ${drafted} · 검수 ${reviewed}`);
    return;
  }
  if(cmd === 'apply'){
    const files = rest.filter(a => a.endsWith('.json'));
    if(!files.length) throw new Error('넣을 묶음 파일을 준다: apply docs/content/spacing-batches/batch-01.json');
    const src = webSources(web);
    const rows = files.flatMap(f => readJson(path.resolve(f)).items);
    const report = applyReviewed(rows, src);
    console.log(JSON.stringify({ applied: report.applied.length, skipped: report.skipped.length, conflicts: report.conflicts, missing: report.missing }, null, 2));
    if(report.conflicts.length || report.missing.length) process.exitCode = 1;
    if(!rest.includes('--write')){ console.log('미리 보기다. 웹 원본에 쓰려면 --write'); return; }
    if(report.applied.length){ writeLike(src.files.adapted, src.adaptedDoc); writeLike(src.files.blog, src.blog); }
    console.log(`웹 원본에 ${report.applied.length}개를 넣었다. 웹 저장소에서 빌드·검사 후 커밋한다.`);
    return;
  }
  console.log('사용법: build [--web dir] [--size 50] [--force] | status | apply <batch.json...> [--web dir] [--write]');
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)){
  try { main(process.argv.slice(2)); } catch(e){ console.error(e.message); process.exitCode = 1; }
}
