# 가로세로 퍼즐 늘리기와 어려움 단계 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 앱 조합 퍼즐에 어려움 단계를 더하고(C), 웹 저장소에서 뜻 문제로 새 판 12개(A)와 옛 18판을 10×10으로 줄인 판(B)을 만들어 사람 승인 뒤 공개한다.

**Architecture:** C는 앱 `src/core/crossword-make.ts`가 묶음의 어려움 판 낱말을 풀로 쓰게 한다(묶음 형식 변경 없음). A·B는 웹 저장소의 기존 퍼즐 도구(`scripts/tools/crossword/`) 옆에 초안 만드는 CLI 두 개를 더하고, 초안→공개 변환이 `learning`·`_source`·`level`을 지키게 고친다. 공개는 웹 `config/content-release.json`의 `crosswordIds`로만.

**Tech Stack:** 앱: Expo/TypeScript, Jest, @testing-library/react-native 14(`await render`). 웹: Node ESM, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-10-crossword-more-design.md`

## Global Constraints

- 판 크기 최대 10×10(A·B 모두). 웹 `validateBoard`는 4~15를 허용하지만 새 판은 10 이하.
- 웹 배포 검사(`scripts/lib/release-content.mjs`)는 공개 판마다 `learning.intro`·`learning.checkedAt`(YYYY-MM-DD)·`learning.notes[{title,text}]`(1개 이상), 낱말마다 `_source.link`(stdict 항목 URL)·`_source.license === 'https://creativecommons.org/licenses/by-sa/2.0/kr/'`·`_source.checkedAt`를 요구한다. 사전 링크를 못 찾은 낱말은 판에 넣지 않는다.
- 힌트에 답이 들어가면 안 된다. 앱 묶음에 방송 문장이 들어가면 안 된다(초안 경고 '힌트가 방송 문장과 비슷함'이 남은 낱말은 승인 전 고친다).
- 묶음 형식(`src/core/types.ts` ↔ 웹 `scripts/lib/app-pack.mjs`)은 바꾸지 않는다.
- 사람이 승인 화면에서 승인하기 전에는 `crosswordIds`에 넣지 않는다. 웹 배포는 사용자 확인 뒤에.
- 앱: `npm.cmd test`, `npx.cmd tsc --noEmit`. 웹: `npm.cmd test`. 커밋 뒤 push하고 `git rev-parse HEAD origin/main`. `assets/pack.json`은 통째로 읽지 않는다.
- 웹 저장소 작업 트리에 사용자의 수정 중인 파일이 많다(`git status`). 내가 만든 파일만 `git add`로 골라 커밋한다.

## Review Focus

1. 묶음에 어려움 판이 없거나 낱말이 8개 미만이면 어려움 버튼이 보이지 않아야 한다(옛 묶음·원격 묶음 교체) → Task 1·2 테스트.
2. 어려움 판의 같은 낱말이 두 판에 있어도 조합 판에는 한 번만 → Task 1 테스트.
3. 승인된 판을 승인 화면에서 다시 승인해도 `learning`·`_source`가 사라지지 않아야 한다 → Task 3 테스트.
4. A 판끼리, 그리고 기존 판과 낱말이 겹치지 않아야 한다 → Task 4 테스트.
5. B에서 10개 아래로 줄어든 판은 초안을 만들지 않고 보고만 → Task 5 테스트.

---

## 앱 저장소 (D:\projects\woorimal_app)

### Task 1: 조합 퍼즐 어려움 풀

**Files:**
- Modify: `src/core/crossword-make.ts`
- Test: `src/core/__tests__/crossword-make.test.ts`

**Interfaces:**
- Produces: `type MadeLevel = 'easy' | 'normal' | 'hard'`; `puzzlePool(questions: AppQuestion[], level: MadeLevel, crosswords?: AppCrossword[]): PoolWord[]`; `canMakeCrossword(questions: AppQuestion[], level: MadeLevel, crosswords?: AppCrossword[]): boolean`; `makeCrossword(questions, opts)`의 `Opts`에 `crosswords?: AppCrossword[]`.

- [ ] **Step 1: 실패하는 테스트 쓰기** (기존 파일에 더한다)

```ts
const hardBoards = (pack.crosswords as AppCrossword[]).filter(b => b.level === 'hard');

test('puzzlePool hard: 묶음 어려움 판의 낱말·힌트만, 2~5글자, 같은 낱말은 하나', () => {
  const dup = { ...hardBoards[0], id: 'cw-dup' }; // 같은 낱말이 두 판에
  const pool = puzzlePool(questions, 'hard', [...hardBoards, dup]);
  const answers = pool.map(w => w.answer);
  expect(new Set(answers).size).toBe(answers.length);
  expect(pool.every(w => /^[가-힣]{2,5}$/.test(w.answer))).toBe(true);
  const e = hardBoards[0].entries.find(x => /^[가-힣]{2,5}$/.test(x.answer))!;
  expect(pool).toContainEqual({ key: `${hardBoards[0].id}:${e.answer}`, answer: e.answer, clue: e.clue });
  expect(puzzlePool(questions, 'hard', pack.crosswords.filter((b: AppCrossword) => b.level !== 'hard'))).toEqual([]);
  expect(puzzlePool(questions, 'hard')).toEqual([]);
});

test('canMakeCrossword: 어려움 풀이 8개 미만이면 false', () => {
  expect(canMakeCrossword(questions, 'hard', hardBoards)).toBe(true);
  expect(canMakeCrossword(questions, 'hard', [])).toBe(false);
  const tiny = { ...hardBoards[0], entries: hardBoards[0].entries.slice(0, 7) };
  expect(canMakeCrossword(questions, 'hard', [tiny])).toBe(false);
  expect(canMakeCrossword(questions, 'normal')).toBe(true);
});

test('makeCrossword hard: 어려움 판 낱말로 9×9 안에 이어진 판, level hard', () => {
  const pool = new Set(puzzlePool(questions, 'hard', hardBoards).map(w => w.answer));
  const b = makeCrossword(questions, { level: 'hard', id: 'made-1', num: 1, rng: seededRng(7), crosswords: hardBoards })!;
  expect(b.level).toBe('hard');
  expect(b.entries.length).toBeGreaterThanOrEqual(8);
  expect(b.entries.every(e => pool.has(e.answer))).toBe(true);
  expect(b.rows).toBeLessThanOrEqual(MAKE_SIZE);
  expect(validCrossword(b)).toBe(true);
  noStrayWords(b); connected(b);
});
```

- [ ] **Step 2: 실패 확인** — `npm.cmd test -- crossword-make` → `canMakeCrossword` 없음/hard 풀 빈 배열로 FAIL.

- [ ] **Step 3: 구현** — `puzzlePool`: `level === 'hard'`면 `crosswords`의 `level === 'hard'` 판 entries에서 `/^[가-힣]{2,5}$/`이고 `!clue.includes(answer)`인 것을 처음 나온 것만(키 `${board.id}:${answer}`). 쉬움·보통은 지금 그대로. `canMakeCrossword`는 `puzzlePool(...).length >= MIN_WORDS`. `makeCrossword`·`attempt`는 `puzzlePool(questions, level, crosswords)`를 쓴다. 파일 머리 주석에 어려움 풀 출처를 한 줄 더한다.

- [ ] **Step 4: 통과 확인** — `npm.cmd test -- crossword-make` PASS.

- [ ] **Step 5: 커밋** — `feat: 조합 퍼즐 어려움 풀(묶음의 어려움 판 낱말)`

### Task 2: 어려움 버튼과 연결

**Files:**
- Modify: `src/state/GameProvider.tsx:451-472`(makePuzzle), `src/app/puzzles.tsx:2,55-70`
- Test: `src/components/__tests__/puzzle.test.tsx`(목록 화면 테스트가 이미 있는 곳; 없으면 같은 폴더에 `puzzles.test.tsx`)

**Interfaces:**
- Consumes: Task 1의 `canMakeCrossword`, `Opts.crosswords`.

- [ ] **Step 1: 실패하는 테스트** — 기존 목록 화면 테스트의 렌더 방식을 따라 두 경우:
  - 내장 묶음(어려움 판 2개)으로 렌더 → `getByText('어려움 새 판')` 있음, 누르면 `makePuzzle`이 `'hard'`로 불린다(또는 만든 판으로 이동).
  - `crosswords`에서 어려움 판을 뺀 묶음 → `queryByText('어려움 새 판')`이 null.
- [ ] **Step 2: 실패 확인** — `npm.cmd test -- puzzle` FAIL.
- [ ] **Step 3: 구현** — `makePuzzle`이 `crosswords: pack.crosswords`를 넘긴다. `puzzles.tsx`는 `(['easy','normal','hard'] as const).filter(l => canMakeCrossword(pack.questions, l, pack.crosswords))`로 버튼을 만든다(`useMemo`). 머리 주석 "(쉬움·보통)" → "(쉬움·보통·어려움)". `LEVEL_LABELS`에 hard가 이미 있는지 확인하고 없으면 '어려움'.
- [ ] **Step 4: 통과 확인** — `npm.cmd test` 전체 PASS, `npx.cmd tsc --noEmit` 오류 없음.
- [ ] **Step 5: 커밋·push** — `feat: 조합 퍼즐 어려움 새 판 버튼`, push, `git rev-parse HEAD origin/main` 같음. 앞선 설계 문서 `2026-11-20-crossword.md`의 "조합 퍼즐" 언급이 있으면 어려움을 한 줄 더한다.

---

## 웹 저장소 (D:\projects\woorimal_contest)

### Task 3: 초안이 learning·_source·level을 지키게

**Files:**
- Modify: `scripts/tools/crossword/draft.mjs`(makeDraft, publicBoard), `scripts/tools/crossword/review-api.mjs`(putBoard, draftFromBoard), `scripts/tools/crossword-review/app.js`(난이도 고르기)
- Test: `tests/tools/crossword/draft.test.mjs`, Create `tests/tools/crossword/review-api.test.mjs`

**Interfaces:**
- Produces: `makeDraft({ ..., learning?, entries[i].clue?, entries[i]._source? })` — 넘긴 clue·`_source`·`learning`을 초안에 그대로 둔다(clue 없으면 ''). `publicBoard(draft)` — `learning`이 있으면 그대로, 낱말의 `_source`가 있으면 그대로 공개 판에 옮긴다. `learning`이 없거나 intro·notes가 비면 throw('학습 안내가 없습니다'). putBoard 본문에 `level`('easy'|'normal'|'hard') 허용, 바뀌면 `_status: 'draft'`.

- [ ] **Step 1: 실패하는 테스트**
  - `publicBoard: learning·_source를 옮긴다` — 승인된 초안(`learning: {intro:'a', checkedAt:'2026-12-10', notes:[{title:'t',text:'x'}]}`, 낱말 `_source:{link:'https://stdict.korean.go.kr/search/searchView.do?word_no=1', license, checkedAt}`) → 결과 `board.learning` deepEqual, `board.entries[0]._source` deepEqual.
  - `publicBoard: 학습 안내가 없으면 거절` — `learning` 없는 승인 초안 → `assert.throws(..., /학습 안내/)`.
  - `makeDraft: 넘긴 힌트·출처를 둔다` — entries에 clue·`_source` → 초안에 같음, `_approved:false`.
  - review-api: `createCrosswordReviewHandler({root: 임시폴더})`를 `http.createServer`에 붙여 포트 0으로 띄우고 — (a) `PUT /api/boards/cw-001`(실제 경로는 review-api.mjs 라우팅을 따른다)에 `{level:'hard'}` → 응답·파일의 level이 hard, `_status`가 draft; (b) 공개 판만 있는 id(초안 없음)를 GET하면 `learning`이 응답에 남아 있다.
  - 기존 draft 테스트 중 learning 없이 publicBoard를 부르는 것은 fixture에 learning을 더해 맞춘다.
- [ ] **Step 2: 실패 확인** — `npm.cmd test` 해당 테스트 FAIL.
- [ ] **Step 3: 구현** — 위 Interfaces대로. `app.js`: 판 머리(`draft.id · LEVEL`) 옆에 쉬움·보통·어려움 `<select>`, 바꾸면 `draft.level` 갱신·`markDirty()`, 저장 본문(`theme: draft.theme` 있는 곳)에 `level` 포함. 초안이 없는 공개 판은 `disabled`(theme 입력과 같은 규칙).
- [ ] **Step 4: 통과 확인** — 웹 `npm.cmd test` 전체 PASS.
- [ ] **Step 5: 커밋** — 고친 파일만 add. `feat: 퍼즐 초안이 학습 안내·사전 출처·난이도를 지키게`

### Task 4: 뜻 문제로 초안 만들기 (A)

**Files:**
- Create: `scripts/tools/crossword/pack-words.mjs`, `scripts/tools/crossword-from-pack.mjs`
- Modify: `package.json`(scripts에 `"crossword:from-pack": "node scripts/tools/crossword-from-pack.mjs"`)
- Test: Create `tests/tools/crossword/pack-words.test.mjs`

**Interfaces:**
- Produces:
  - `packPool(pack): {key, answer, clue, explain, source}[]` — 뜻 문제(`type==='meaning'`), `!easy`, `/^[가-힣]{2,5}$/`, `!prompt.includes(answer)`, 같은 답은 처음 것만. `clue = prompt`.
  - `pickWords(pool, { count, avoid: Set<string>, level: 'normal'|'hard', rand }): PoolWord[]` — `avoid`에 든 답 제외. hard는 4~5글자이면서 `source==='adapted'`인 것 → 4~5글자 → 나머지 순으로 앞에 두고 각 무리 안에서 섞는다. normal은 2~3글자를 앞에. 앞에서 `count`개.
  - `learningFor(level, entries: {answer, explain}[], today: string): {intro, checkedAt, notes}` — intro는 level별 고정 문구(normal: '여러 문제에서 모은 낱말이에요. 뜻풀이를 끝까지 읽고 낱말을 떠올려 보세요.', hard: '자주 쓰지 않는 낱말을 모았어요. 막히면 엇갈리는 낱말부터 채워 보세요.'), notes는 `explain`이 빈 문자열이 아닌 낱말 앞에서 3개 `{title: answer, text: explain}`.
  - CLI `crossword-from-pack.mjs --level normal|hard --count 6 --start cw-029 --size 10 [--seed 1]`: `public/app/pack.json`을 읽고(없으면 `npm.cmd run build` 하라는 안내 뒤 종료 1), avoid = `data/crosswords/*.json`·`work/crossword/*.json`의 모든 답. 판마다: `pickWords(count 20)` → 각 낱말 `lookup`+`pickSense`(기존 stdict.mjs, 인자 `meaning`에 문제 뜻풀이)로 링크를 못 얻은 낱말은 버림 → `layoutBoard(words, {rows:size, cols:size, seed})` → 놓인 낱말이 12~16개가 아니면 seed+1로 최대 20번 → 못 맞추면 보고하고 다음 판. 성공한 판은 `makeDraft`에 `theme: '${보통|어려운} 낱말 모음 ${n}'`, 낱말마다 `clue`, `_source: {dictionary:'표준국어대사전', checkedAt: today, link, license, use:'adapted', question: key}`, `learning: learningFor(...)`를 넣어 `work/crossword/{id}.json`. 쓴 낱말은 avoid에 더해 다음 판과 겹치지 않게. id는 `--start`부터 1씩, 이미 있는 파일은 건너뛴다.
- [ ] **Step 1: 실패하는 테스트** — fixture 묶음(직접 만든 질문 8~10개)으로:
  - `packPool`: easy 문제·6글자·뜻풀이에 답 노출·중복 답이 빠진다.
  - `pickWords`: avoid 제외, hard에서 4~5글자 adapted가 앞, 결과 길이 = count(풀이 충분할 때).
  - `learningFor`: explain 빈 낱말을 건너뛰고 notes 최대 3개, checkedAt = today.
  - CLI 함수(`generateFromPack({root, args, fetch, env, log})`로 export해 기존 `generate` 테스트처럼): 가짜 fetch(모든 낱말에 링크 하나), 임시 root에 `public/app/pack.json`·`data/crosswords/cw-001.json`(답 하나를 avoid로) → 초안 파일이 생기고, 모든 낱말에 clue·`_source.link`, avoid 낱말 없음, rows·cols 10 이하.
- [ ] **Step 2: 실패 확인** — FAIL(모듈 없음).
- [ ] **Step 3: 구현** — 위 Interfaces대로. stdict 호출 실패 낱말은 버리고 log.
- [ ] **Step 4: 통과 확인** — 웹 `npm.cmd test` PASS.
- [ ] **Step 5: 커밋** — `feat: 뜻 문제로 퍼즐 초안을 만드는 도구`

### Task 5: 옛 판을 10×10으로 줄인 초안 (B)

**Files:**
- Create: `scripts/tools/crossword-resize.mjs`
- Modify: `package.json`(`"crossword:resize": "node scripts/tools/crossword-resize.mjs"`)
- Test: Create `tests/tools/crossword/resize.test.mjs`

**Interfaces:**
- Consumes: `layoutBoard`, `makeDraft`(Task 3), `lookup`/`pickSense`, Task 4의 `packPool`(낱말 해설 찾기용).
- Produces: `resizeBoard(board, { size, seeds = 20 }): { entries, dropped } | null` — 판의 답들로 seed 1..seeds 배치 중 가장 많이 놓인 것; 놓인 낱말이 10개 미만이면 null. 놓인 낱말의 clue는 원래 판의 clue. CLI `--ids cw-003,cw-004,... --size 10`: 판마다 `resizeBoard` → null이면 "cw-0xx: n개만 들어가 싣지 않음" 로그 → 링크 조회(못 얻은 낱말은 빼고, 빼서 10개 미만이면 역시 건너뜀; 빼면 배치가 끊길 수 있으니 조회를 배치 **전에** 해서 링크 있는 낱말만 배치한다) → `makeDraft`(id·theme·level 그대로, `learning`은 `learningFor`와 같은 방식으로 묶음 문제 해설이 있는 낱말에서; 3개 미만이면 있는 만큼, 0개면 notes 빈 채 — 승인 전 Task 6에서 채운다) → `work/crossword/{id}.json`. 이미 있는 초안은 `--force` 없이는 덮지 않는다(지금 `work/crossword/`에 옛 초안이 있으니 `--force`로 쓴다는 것을 로그로 알린다).
- [ ] **Step 1: 실패하는 테스트** — `resizeBoard`: 14×14 fixture 판(서로 엇갈리는 낱말 12개) → 10×10 이하, 결과 clue가 원래 clue와 같음; 서로 안 엇갈리는 낱말뿐인 판 → null. CLI: 가짜 fetch로 임시 root에서 초안 생성, 10개 미만 판은 파일 없음·로그 있음.
- [ ] **Step 2: 실패 확인** — FAIL.
- [ ] **Step 3: 구현** — 위대로.
- [ ] **Step 4: 통과 확인** — 웹 `npm.cmd test` PASS.
- [ ] **Step 5: 커밋** — `feat: 옛 퍼즐 판을 작게 다시 배치하는 도구`

### Task 6: 초안 만들기와 검수 (콘텐츠, Claude)

**Files:** `work/crossword/*.json`(커밋하지 않는 작업 폴더인지 `.gitignore` 확인; 커밋 대상 아님), `data/crosswords/cw-025.json`·`cw-026.json`, `config/content-release.json`, `tests/tools/crossword/content.test.mjs`

- [ ] **Step 1: 기존 판 손보기** — cw-025·026 `level: 'easy'`, `crosswordIds`에서 cw-023·024 제거. `content.test.mjs`의 specs에서 025·026 level을 easy로. 웹 `npm.cmd test` PASS → 커밋 `content: 쉬운 퍼즐 판 난이도 조정`.
- [ ] **Step 2: 초안 만들기** — `npm.cmd run build`(묶음 최신화) → `npm.cmd run crossword:resize -- --ids cw-003,...,cw-022 --size 10 --force` → `npm.cmd run crossword:from-pack -- --level normal --count 6 --start cw-029` → `--level hard --count 6 --start cw-035`. 놓인 낱말 수·빠진 판을 표로 기록.
- [ ] **Step 3: 검수** — 초안마다: 경고(방송 문장 비슷함·답 노출·뜻 여러 개) 해결, B 판 notes 비면 직접 써서 채움, 어려움 판에 쉬운 낱말이 보이면 표시. 각 초안에 `_review: {checkedAt, reviewer:'Claude', humanReviewed:false, notes:[...]}`. 승인(`_approved`)은 하지 않는다.
- [ ] **Step 4: 사람에게 넘기기** — `npm.cmd run crossword:review`로 승인 화면을 띄우고, 판 목록·낱말 수·검수 의견 요약을 사용자에게 보인다. **여기서 멈추고 사용자 승인을 기다린다.**

### Task 7: 공개 목록·빌드·앱 묶음 (사용자 승인 뒤)

**Files:** `config/content-release.json`, `tests/tools/crossword/content.test.mjs`; 앱 `assets/pack.json`

- [ ] **Step 1: 테스트 먼저** — `content.test.mjs`에 새 테스트: 승인된 새 판 id 목록마다 `validateBoard` 빈 배열, rows·cols ≤ 10, 낱말 10개 이상, 중복 답 없음, 힌트에 답 없음, 모든 낱말 교차, `_source.link` stdict·license·checkedAt, `learning.intro`·notes 1개 이상. 실행해 통과(승인 화면이 이미 data에 썼으므로).
- [ ] **Step 2: 공개 목록** — 승인된 id를 `crosswordIds`에 추가. `npm.cmd run build` 성공(배포 검사 통과), `npm.cmd test` PASS. 커밋 `content: 퍼즐 N판 공개`, push.
- [ ] **Step 3: 배포** — 사용자에게 웹 배포 여부를 묻고, 허락하면 웹 배포 절차대로.
- [ ] **Step 4: 앱 묶음** — 앱에서 `npm.cmd run sync-pack` → `node -e`로 `crosswords` 개수·난이도 분포만 확인 → `npm.cmd test`(pack-contract·crossword-make 포함) PASS → 커밋 `chore: 내장 묶음 갱신(퍼즐 N판)`, push, `git rev-parse HEAD origin/main`.
