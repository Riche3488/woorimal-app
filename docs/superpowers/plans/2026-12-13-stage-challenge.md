# 하트 없는 기본 게임 · 오답 보기 다시 보기 · 단계 겨루기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기본 게임에서 하트를 없애 10문제를 다 풀게 하고, 보기형 오답이면 보기를 다시 보여 주고, 5단계 10문제·3번 틀리면 끝나는 '단계 겨루기' 모드를 더한다.

**Architecture:** 기존 판 엔진(`src/core/round.ts`·`session.ts`)을 그대로 쓴다. 기본 게임은 `policyFor`에서 하트만 `null`로 바꾼다. 단계 겨루기는 새 `RoundMode` `'stages'`(하트 3, 다시 풀기 없음)와 순수 함수 모듈 `src/core/stages.ts`(문제 고르기·단계 계산·결과 요약)로 만든다. 화면은 `PlayScreen` 위쪽 줄, 피드백 자리, 결과 화면, 홈에 표시만 더한다.

**Tech Stack:** Expo SDK 58, TypeScript, expo-router, Jest + `@testing-library/react-native` 14(`await render`, `await fireEvent`).

**Spec:** `docs/superpowers/specs/2026-12-13-stage-challenge-design.md`

## Global Constraints

- 테스트를 먼저 쓴다. 실행: `npm.cmd test -- <경로>`(PowerShell) / `npx.cmd jest <경로>`(Git Bash).
- 단계 구성 고정: `chosung` → `meaning` → `spelling` → `proverb` → `spacing`, 단계당 2문제, 모두 10문제.
- 단계 겨루기 정책: `{ hearts: 3, timed: true, retry: false }`, `rewardPolicy`는 다른 모드처럼 `'learning-v2'`(GameProvider가 넘김).
- 기본 게임 정책: `hearts: null`, `timed: true`, `retry: false`.
- 문구(그대로): 홈 기본 게임 부제 `10문제 · 끝까지`, 홈 카드 `단계 겨루기` / `5단계 10문제 · 3번 틀리면 끝`, 결과 제목 탈락 `N단계에서 멈췄어요`·완주 `5단계 완주!`, 결과 버튼 `다시 도전`, 문제 화면 띠 `N단계 · 유형이름`(유형 이름은 `TYPE_LABELS`).
- 저장 형식(`SessionSnapshot`)에 새 필드를 더하지 않는다. 단계는 문제 번호로 계산한다.
- 이 저장소에서 문제 내용을 고치지 않는다.
- 커밋 뒤 push하고 `git rev-parse HEAD origin/main`이 같은지 본다.

## Review Focus

1. **예전 기본 게임 세션 이어 하기**: 하트 3으로 저장된 `normal` 세션은 저장된 `policy.hearts`대로 계속된다(하트가 보이고 0이면 끝). → Task 1 테스트.
2. **단계 겨루기에서 시간 초과·모르겠어요도 틀림으로 센다**: 세 번째가 시간 초과여도 판이 끝난다. → Task 1 테스트.
3. **보기로 풀기 꺼짐**: 첫소리·뜻·속담은 직접 입력 문제로 나와도 단계 순서·단계 띠가 맞다(`withChoiceMode`가 순서를 바꾸지 않음). → Task 3 테스트.
4. **오답 보기 표시에서 고른 답이 보기 글자와 공백 등으로 다를 때**: `normalizeAnswer`로 비교해 고른 보기를 찾는다. 못 찾으면 정답만 표시. → Task 4 테스트.
5. **문제가 모자란 묶음(원격 묶음에서 유형 하나가 빠짐)**: `pickStageRound`가 빈 배열 → 홈 카드 숨김, `begin('stages')`는 '풀 문제가 없어요.' → Task 2·5 테스트.

---

### Task 1: 모드·정책 — 기본 게임 하트 없음, `stages` 모드

**Files:**
- Modify: `src/core/session.ts:7`(RoundMode), `:62-74`(policyFor), `:213`(parseSession 모드 목록)
- Modify: `src/core/home-today.ts:13-17`(MODE_NAMES, NORMAL.sub)
- Modify: `src/core/result-actions.ts:22-24`(label)
- Modify: `src/app/play.tsx:14`(MODES)
- Modify: `src/app/index.tsx:102`(기본 게임 접근성 라벨 `10문제 · 하트 3개` → `10문제 · 끝까지`, 화면 부제도 같은 문구)
- Test: `src/core/__tests__/session.test.ts`, `src/core/__tests__/result-actions.test.ts`, `src/core/__tests__/home-today.test.ts`

**Interfaces:**
- Produces: `RoundMode` = `'normal' | 'review' | 'challenge' | 'starred' | 'practice' | 'quick' | 'stages'`; `policyFor('stages')` → `{ hearts: 3, timed: true, retry: false, ... }`; `MODE_NAMES.stages = '단계 겨루기'`.

- [ ] **Step 1: 실패하는 테스트 쓰기**
  - `session.test.ts` `policyFor: 기본 게임은 하트 없이, 단계 겨루기는 하트 3·다시 풀기 없음` — `policyFor('normal').hearts` `null`, `.timed` `true`, `.retry` `false`; `policyFor('stages')`의 `hearts` `3`, `timed` `true`, `retry` `false`; `policyFor('challenge').hearts` `5`(그대로).
  - `session.test.ts` `기본 게임은 4번 틀려도 10문제를 다 푼다` — 10문제 `createSession(..., policyFor('normal'))`, `reduceSession`으로 오답 4번+`next` 반복 후 `phase`가 `'question'`이고 `round.index === 4`.
  - `session.test.ts` `단계 겨루기는 세 번째 틀림(시간 초과 포함)에서 끝난다` — 오답 2번 뒤 `{kind:'tick'}`로 시간 초과 → 그 뒤 `phase === 'ready-to-finish'`, `round.hearts === 0`.
  - `session.test.ts` `예전 기본 게임 세션(하트 3)은 저장된 하트대로 끝난다` — `policy: {...policyFor('normal'), hearts: 3}`로 만든 세션에서 오답 3번 → `ready-to-finish`; 그리고 `parseSession`이 `context.mode: 'stages'` 세션을 받아들임.
  - `result-actions.test.ts` `단계 겨루기 결과 버튼은 '다시 도전'` — `resultAction({mode:'stages',...}, ...)` → `{label:'다시 도전', target:'play', mode:'stages'}`.
  - `home-today.test.ts` 기존 NORMAL 기대값의 `sub`를 `'10문제 · 끝까지'`로.
- [ ] **Step 2: 실행해 실패 확인** — `npx.cmd jest src/core/__tests__/session.test.ts src/core/__tests__/result-actions.test.ts src/core/__tests__/home-today.test.ts` → 새 테스트 FAIL.
- [ ] **Step 3: 구현** — 위 파일들의 모드 목록에 `'stages'` 추가, `policyFor`의 hearts 식을 `study || quick || normal → null, challenge → 5, stages → 3`으로. `play.tsx` `MODES`에 `'stages'`. TS가 `Record<RoundMode, …>`에서 빠진 키를 알려 주면 모두 채운다(`MODE_NAMES` 등).
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, `npx.cmd tsc --noEmit` 오류 없음. 기존 테스트 중 '기본 게임 하트 3'을 기대하던 것이 깨지면 새 규칙에 맞게 고친다(예: `play.test.tsx`, `app-scenarios.test.tsx`의 하트 표시·'하트를 다 썼어요').
- [ ] **Step 5: 커밋** — `feat: 기본 게임 하트 없애기, 단계 겨루기 모드 정책`

### Task 2: `src/core/stages.ts` — 단계 계산·문제 고르기·결과 요약

**Files:**
- Create: `src/core/stages.ts`
- Test: `src/core/__tests__/stages.test.ts`

**Interfaces:**
- Consumes: `pickTypeRound(questions, progress, type, { count, rng, now })`(`src/core/picker.ts:113`, 최근·자주 본 문제를 뒤로 미는 기존 순서), `normalizeAnswer`(`grading.ts`).
- Produces:
  - `export const STAGE_TYPES: QuestionType[] = ['chosung','meaning','spelling','proverb','spacing']`
  - `export const STAGE_SIZE = 2`
  - `export function stageOf(index: number): number` — 0부터 센 문제 번호 → 1~5단계.
  - `export function pickStageRound(questions: AppQuestion[], progress: Progress, opts: { rng?: () => number; now?: number }): AppQuestion[]` — 10문제 또는 `[]`.
  - `export type StageSummary = { reached: number; cleared: boolean; marks: boolean[][] }` — `marks[s]`는 s+1단계의 답한 문제 정답 여부.
  - `export function stageSummary(results: { correct: boolean }[], total: number): StageSummary` — `reached` = 마지막으로 답한 문제의 단계(답 없음이면 1), `cleared` = `results.length === total && total > 0 && 틀림 < 3`.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`stages.test.ts`, 유형마다 쉬움 3·어려움 3인 가짜 묶음 사용)
  - `stageOf: 0·1→1, 2·3→2, 8·9→5`.
  - `pickStageRound: 유형 순서대로 단계당 2문제` — 결과 `.map(q=>q.type)` = `['chosung','chosung','meaning','meaning','spelling','spelling','proverb','proverb','spacing','spacing']`.
  - `pickStageRound: 1·2단계는 쉬운 문제, 3~5단계는 어려운 문제를 먼저` — 앞 4문제 `easy === true`, 뒤 6문제 `easy === false`.
  - `pickStageRound: 어려운 문제가 없는 유형은 쉬운 문제로 채운다` — 속담을 모두 easy로 만든 묶음에서 7·8번째가 속담.
  - `pickStageRound: 같은 정답 낱말은 한 번만` — 첫소리와 뜻에 같은 `answer`를 넣은 묶음에서 결과 정답이 모두 다름(`normalizeAnswer` 기준).
  - `pickStageRound: 한 유형이라도 2문제를 못 채우면 빈 배열` — 띄어쓰기 1문제뿐인 묶음 → `[]`.
  - `stageSummary` — 결과 `[T,T,T,F,F,F]`, total 10 → `{ reached: 3, cleared: false, marks: [[true,true],[true,false],[false,false]] }`; 10문제 중 2번 틀림 → `cleared: true, reached: 5`; `[]` → `reached: 1, cleared: false, marks: []`.
- [ ] **Step 2: 실패 확인** — `npx.cmd jest src/core/__tests__/stages.test.ts` → 모듈 없음 FAIL.
- [ ] **Step 3: 구현** — 유형마다 `pickTypeRound(..., { count: 큰 수(예: 30), rng, now })`로 후보 순서를 얻고, 단계 1·2는 easy 후보를 앞으로, 3~5는 hard 후보를 앞으로 안정 정렬한 뒤 이미 쓴 정답 낱말을 건너뛰며 2개를 고른다.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS.
- [ ] **Step 5: 커밋** — `feat: 단계 겨루기 문제 고르기·단계 계산`

### Task 3: GameProvider에서 `begin('stages')`

**Files:**
- Modify: `src/state/GameProvider.tsx:300-316`(문제 고르기 분기)
- Test: `src/state/__tests__/provider.test.tsx`

**Interfaces:**
- Consumes: `pickStageRound`(Task 2), `policyFor('stages')`(Task 1).
- Produces: `sessions.begin('stages')` → 10문제 세션, `context.mode === 'stages'`, `policy.hearts === 3`.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`provider.test.tsx`, 기존 테스트의 묶음·Provider 렌더 방식을 따른다)
  - `begin('stages')는 단계 순서의 10문제·하트 3으로 시작한다` — `session.round.questions.map(q=>q.type)`가 Task 2의 순서, `session.policy.hearts === 3`, `session.policy.retry === false`.
  - `보기로 풀기가 꺼져도 단계 순서는 그대로` — `settings.choiceMode: false`로 같은 검사.
  - `문제가 모자라면 begin('stages')는 '풀 문제가 없어요.'로 실패` — 띄어쓰기 없는 묶음.
- [ ] **Step 2: 실패 확인** — `npx.cmd jest src/state/__tests__/provider.test.tsx` → 새 테스트 FAIL.
- [ ] **Step 3: 구현** — 분기에 `mode === 'stages' ? pickStageRound(p.questions, latest.progress, { now })`를 더한다. 그 뒤 `withChoiceMode`는 다른 모드처럼 적용(`stages`를 제외 목록에 넣지 않는다).
- [ ] **Step 4: 통과 확인** — PASS.
- [ ] **Step 5: 커밋** — `feat: 단계 겨루기 판 시작`

### Task 4: 오답 때 보기 다시 보여 주기

**Files:**
- Modify: `src/components/answers.tsx`(새 컴포넌트 `ChoiceReview`)
- Modify: `src/components/PlayScreen.tsx:181` 근처(피드백 위에 `ChoiceReview`)
- Test: `src/components/__tests__/quiz-feedback.test.tsx` 또는 `play.test.tsx`

**Interfaces:**
- Produces: `export function ChoiceReview({ choices, answer, picked }: { choices: string[]; answer: string; picked: string | null }): JSX.Element` — 누를 수 없는 보기 목록. 정답 보기 앞에 `✓`, 고른 오답 앞에 `✕`, 접근성 라벨 `"<보기> · 정답"` / `"<보기> · 내가 고른 답"`.
- `picked`: 정답이 아닌 결과에서 `result.userAnswer`(시간 초과·모르겠어요는 `null`). 다시 풀기 단계가 있었던 문제는 첫 오답(`result.userAnswer`)을 쓴다.

- [ ] **Step 1: 실패하는 테스트 쓰기**
  - `보기 문제를 틀리면 보기를 다시 보여 주고 고른 답과 정답을 표시한다` — 보기형 문제로 기본 게임 화면 렌더, 오답 보기 누름 → `getByLabelText('제바람 · 내가 고른 답')`, `getByLabelText('족제비 · 정답')`이 있고, 둘 다 눌러도 아무 일 없음(`onPick` 없음).
  - `시간 초과면 정답만 표시한다` — tick으로 시간 초과 → `'족제비 · 정답'` 있음, `'· 내가 고른 답'` 라벨 없음.
  - `맞히면 보기 목록을 다시 보여 주지 않는다` — 정답 누름 → `queryByLabelText('족제비 · 정답')` 없음.
  - `고른 답과 보기 글자가 공백만 달라도 찾는다` — `ChoiceReview` 단독 렌더, `picked: ' 제바람 '` → `'제바람 · 내가 고른 답'` 있음.
- [ ] **Step 2: 실패 확인** — 해당 테스트 파일 실행 → FAIL.
- [ ] **Step 3: 구현** — `PlayScreen` 피드백 단계에서 `q.kind === 'choice' && !last.correct`일 때 `QuizFeedback` 위에 `ChoiceReview`. 비교는 `normalizeAnswer`. 스타일은 `answers.tsx`의 `s.choice` 바탕에 정답(성공 색)·오답(실패 색)·흐림(opacity) — 색은 `ui/theme`의 기존 정답/오답 색.
- [ ] **Step 4: 통과 확인** — PASS, 기존 `play*.test.tsx`·`review-play.test.tsx`도 PASS.
- [ ] **Step 5: 커밋** — `feat: 보기 문제를 틀리면 보기를 다시 보여 주기`

### Task 5: 단계 겨루기 화면 — 문제 화면 띠, 결과, 홈 카드

**Files:**
- Modify: `src/components/PlayScreen.tsx:128-133`(위쪽 줄)
- Modify: `src/app/result.tsx:~104`(제목), 제목 아래 단계 ○✕ 줄
- Modify: `src/app/index.tsx`(기본 게임·퍼즐 아래 가로 카드)
- Test: `src/components/__tests__/play.test.tsx`, `src/components/__tests__/result-receipt.test.tsx`, `src/components/__tests__/home.test.tsx`

**Interfaces:**
- Consumes: `stageOf`, `stageSummary`, `STAGE_TYPES`, `pickStageRound`(Task 2), `TYPE_LABELS`.

- [ ] **Step 1: 실패하는 테스트 쓰기**
  - `play.test.tsx` `단계 겨루기 문제 화면에 단계 띠와 남은 기회를 보인다` — `mode:'stages'` 세션 5번째 문제(index 4)에서 `getByText('3단계 · 맞춤법')`, 남은 기회 접근성 라벨 `'남은 기회 3번'`(오답 1번 뒤 `'남은 기회 2번'`).
  - `play.test.tsx` `기본 게임은 하트 대신 '기본 게임'을 보인다` — `mode:'normal'` 새 정책 세션에서 하트 라벨 없음, `getByText('기본 게임')`.
  - `result-receipt.test.tsx` `단계 겨루기 탈락 결과` — `lastOutcome`이 stages, 결과 `[T,T,T,F,F,F]`·하트 0 → `getByText('3단계에서 멈췄어요')`, 단계 줄 `getByLabelText('1단계 ○○, 2단계 ○✕, 3단계 ✕✕')`, 버튼 `'다시 도전'`.
  - `result-receipt.test.tsx` `단계 겨루기 완주` — 10문제 2번 틀림 → `'5단계 완주!'`.
  - `home.test.tsx` `단계 겨루기 카드` — `getByText('단계 겨루기')`, `getByText('5단계 10문제 · 3번 틀리면 끝')`; 누르면 `router.push({ pathname: '/play', params: { mode: 'stages' } })`(진행 중인 판이 있으면 기존 기본 게임 버튼과 같은 처리). 띄어쓰기 문제가 없는 묶음이면 카드 없음.
- [ ] **Step 2: 실패 확인** — 세 테스트 파일 실행 → FAIL.
- [ ] **Step 3: 구현**
  - `PlayScreen` 위쪽 줄 왼쪽(지금 하트·모드 이름 자리): `stages`면 남은 기회 ●●○(`accessibilityLabel` `남은 기회 N번`). 위쪽 줄 바로 아래에 띠 `N단계 · 유형`(단계가 바뀐 첫 문제에선 강조 색). `normal`이면 `'기본 게임'`. 그 밖은 지금 그대로.
  - `result.tsx` 제목: `lastMode === 'stages'`면 `stageSummary`의 `cleared ? '5단계 완주!' : \`${reached}단계에서 멈췄어요\``. 하트 다 씀 분기보다 먼저 본다.
  - `index.tsx`: `useMemo`로 `pickStageRound(pack.questions, emptyProgress(), { rng: () => 0 }).length > 0`일 때만 카드.
- [ ] **Step 4: 통과 확인** — 세 파일 PASS, 그다음 전체 `npm.cmd test` PASS, `npx.cmd tsc --noEmit` 오류 없음.
- [ ] **Step 5: 커밋·push** — `feat: 단계 겨루기 화면(단계 띠·결과·홈 카드)` → `git push origin main`, `git rev-parse HEAD origin/main` 같음.

### Task 6: 에뮬레이터 확인

- [ ] **Step 1:** run-android 스킬로 개발 빌드 실행. Metro는 `CI=1`이면 파일 감시가 꺼지므로 코드를 바꾼 뒤엔 Metro를 다시 띄운다.
- [ ] **Step 2:** 홈에서 기본 게임 부제 `10문제 · 끝까지`, `단계 겨루기` 카드 확인(스크린샷).
- [ ] **Step 3:** 기본 게임에서 테스트 모드 '오답 제출'로 4번 틀려도 5번째 문제가 나오는지 확인. 보기 문제 오답에서 보기 목록에 ✕·✓가 보이는지 확인.
- [ ] **Step 4:** 단계 겨루기 시작 → `1단계 · 첫소리` 띠, 오답 3번 → 결과 `N단계에서 멈췄어요`와 ○✕ 줄 확인.
- [ ] **Step 5:** 시험으로 바꾼 저장 데이터가 있으면 되돌린다.
