# 홈 '오늘' 카드 개편 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 홈에 상태 한 줄과 '오늘' 카드(지금 할 일 + 오늘의 낱말 + 오늘의 문제)를 두어, 실수로 빠진 낱말·가볍게 5문제 진입과 연속·목표 표시를 누를 곳 9개 이내로 되살린다.

**Architecture:** "지금 할 일" 판단은 기존 `nextLearningAction`(쓰이지 않던 순수 함수)을 날짜 문자열을 받게 고쳐 쓰고, 버튼 글씨·이동 파라미터로 바꾸는 순수 함수 `homeTodayAction`을 `src/core/home-today.ts`에 둔다. `src/app/index.tsx`는 이를 그리기만 한다. 접힘·`DailyMission`·홈의 배치 바꾸기는 지운다.

**Tech Stack:** Expo SDK 58, TypeScript, expo-router, Jest + `@testing-library/react-native` 14(`await render`, `await fireEvent`). Windows에서는 `npm.cmd`.

**Spec:** `docs/superpowers/specs/2026-12-06-home-today-card-design.md`

## Global Constraints

- 홈에서 누를 수 있는 곳(디오라마의 다람쥐 터치 제외)은 기록, 설정, 지금 할 일, 오늘의 낱말, 오늘의 문제, 기본 게임, 퍼즐, 오답노트, 꾸미기 = 9개 + 조건부 아래 링크(진행 중인 판 끝내기 / 최근 결과 보기). 늘리지 않는다.
- 순서: 디오라마 → 상태 한 줄 → 지금 할 일 → 낱말·오늘의 문제 → 기본 게임·퍼즐 → 오답노트·꾸미기.
- 지금 할 일 문구(스펙 표 그대로): `이어 하기 · i/n` / `오늘 목표 달성 ✓`+`가볍게 한 판 더` / `복습 N개 시작`(N≤3)+`하트·시간 없이` / `가볍게 5문제`+`보기로 · 하트·시간 없이` / 퀵 불가 시 `한 판 시작`+`10문제 · 하트 3개`.
- 낱말 카드 화면·퀵 모드·결과 화면은 바꾸지 않는다. 홈에 '보기로/직접 입력' 선택을 넣지 않는다.
- 커밋 뒤 push하고 `git rev-parse HEAD origin/feat/home-today-card`로 확인한다.

## Review Focus

- 진행 중인 판이 있고 오늘 목표도 달성한 날 → 이어 하기가 이긴다(Task 1 테스트 `resume_wins_over_goal_complete`).
- 오늘 복습 7개 → `복습 3개 시작`, 파라미터 `count: '3'`(Task 1 `review_caps_at_three`).
- 퀵 후보가 3개 미만이고 복습 없음 → `한 판 시작`, `mode: normal`(Task 1 `quick_unavailable_falls_back_to_normal`; Task 2 홈 테스트는 문제 1개짜리 묶음이라 자연히 이 경로).
- 카드가 없는 묶음 → 낱말 칸 없음, 오늘의 문제는 그대로 누를 수 있음(Task 2 `pack_without_cards_hides_word_cell`).
- 폭 360·큰 글꼴에서 반반 버튼과 작은 칸이 잘리지 않고 줄바꿈(Task 2 Step 6 기기 확인; `flexWrap`과 `minWidth` 사용).

---

### Task 1: 지금 할 일 판단 (`home-today.ts`)

**Files:**
- Modify: `src/core/goals.ts` (`nextLearningAction` 서명)
- Create: `src/core/home-today.ts`
- Test: `src/core/__tests__/home-today.test.ts`

**Interfaces:**
- Produces:
  - `nextLearningAction(save: SaveData, pack: AppPack, day: string): LearningAction` — 세 번째 인자를 `now: Date`에서 `day: string`(YYYY-MM-DD)으로 바꾼다. 다른 호출부는 없다(`grep -rn nextLearningAction src`로 확인).
  - `type HomeTodayAction = { title: string; sub: string; params: { mode: 'resume' | 'review' | 'quick' | 'normal'; count?: string } }`
  - `homeTodayAction(save: SaveData, pack: AppPack, day: string, quickAvailable: boolean): HomeTodayAction`
  - `export const MODE_NAMES: Record<RoundMode, string> = { normal: '기본 게임', review: '복습', starred: '담은 문제', practice: '유형 연습', challenge: '오늘의 문제', quick: '가볍게' }` — 이어 하기의 작은 글씨.

- [ ] **Step 1: Write the failing tests** in `src/core/__tests__/home-today.test.ts`. 저장은 `defaultSave()`, 묶음은 문제 몇 개짜리 최소 `AppPack`, 날짜 `'2026-12-06'`. 진행 중인 판은 `home.test.tsx`처럼 `createSession(..., policyFor('normal'))`로 만든다(질문 10개, `round.index` 3). 오늘 활동은 `save.activity['2026-12-06'] = { contentIds: ['a','b','c','d','e'], ... }`(필요한 나머지 필드는 `ActivityState` 타입대로). 복습 예정은 `save.progress.stats[key] = { box: 1, dueDay: '2026-12-06', ... }`.

```ts
test('resume_wins_over_goal_complete', () => {
  // 진행 중 판 + 목표 달성
  expect(homeTodayAction(save, pack, day, true)).toEqual({
    title: '이어 하기 · 3/10', sub: '기본 게임', params: { mode: 'resume' } });
});
test('goal_complete_offers_one_more_quick', () => {
  expect(homeTodayAction(save, pack, day, true)).toEqual({
    title: '오늘 목표 달성 ✓', sub: '가볍게 한 판 더', params: { mode: 'quick' } });
});
test('review_caps_at_three', () => {
  // 복습 예정 7개
  expect(homeTodayAction(save, pack, day, true)).toEqual({
    title: '복습 3개 시작', sub: '하트·시간 없이', params: { mode: 'review', count: '3' } });
});
test('default_is_quick_five', () => {
  expect(homeTodayAction(defaultSave(), pack, day, true)).toEqual({
    title: '가볍게 5문제', sub: '보기로 · 하트·시간 없이', params: { mode: 'quick' } });
});
test('quick_unavailable_falls_back_to_normal', () => {
  expect(homeTodayAction(defaultSave(), pack, day, false)).toEqual({
    title: '한 판 시작', sub: '10문제 · 하트 3개', params: { mode: 'normal' } });
  // 목표 달성일에도 퀵 불가면 같은 대체
});
```

- [ ] **Step 2: Run to verify fail**

Run: `npm.cmd test -- src/core/__tests__/home-today.test.ts`
Expected: FAIL — `Cannot find module '../home-today'`.

- [ ] **Step 3: Implement.** `goals.ts`에서 `localDay(now)` 대신 받은 `day`를 쓴다. `homeTodayAction`은 `nextLearningAction(save, pack, day)` 결과를 매핑한다: `mode`가 있고 `resumeSessionId`가 있으면 이어 하기(`save.activeSession.round.index`/`questions.length`, `MODE_NAMES[mode]`); `target === 'home'`이면 목표 달성 줄; `mode === 'review'`면 복습 줄(`count`를 문자열로); 그 밖은 퀵 줄. 목표 달성·퀵 줄에서 `quickAvailable`이 false면 `한 판 시작` 줄로 바꾼다.

- [ ] **Step 4: Run to verify pass**

Run: `npm.cmd test -- src/core/__tests__/home-today.test.ts` → PASS. `npx.cmd tsc --noEmit` → 오류 없음.

- [ ] **Step 5: Commit**

```bash
git add src/core/goals.ts src/core/home-today.ts src/core/__tests__/home-today.test.ts
git commit -m "feat: 홈 지금 할 일 판단 — nextLearningAction을 날짜로, 버튼 문구·이동 매핑"
git push
```

### Task 2: 홈 화면 개편

**Files:**
- Modify: `src/app/index.tsx`
- Modify: `src/components/__tests__/home.test.tsx`
- Delete: `src/components/DailyMission.tsx`, `src/components/__tests__/daily-loop.test.tsx`(이 컴포넌트 단독 테스트 1개뿐)
- Modify: `docs/superpowers/specs/2026-12-03-barn-interactions-design.md:7` — "홈과 장식 도감에서" → "장식 도감에서"

**Interfaces:**
- Consumes: `homeTodayAction(save, pack, day, quickAvailable)`(Task 1), `pickQuickRound`(`src/core/quick-play.ts`), `cardOfDay`(`src/core/cards.ts`), `dailyProgress`, `currentStreak`.

- [ ] **Step 1: Rewrite `home.test.tsx`의 첫 두 테스트**(이어 하기 테스트는 유지하되 지금 할 일 버튼도 `mode: 'resume'`인지 확인 추가). 기존 mock 묶음(문제 1개, 카드 1개 `곳간`, 오늘 `2026-12-03`)을 그대로 쓴다. 이 묶음은 퀵 후보가 3개 미만이라 지금 할 일이 `한 판 시작`이다.

```ts
test('home_shows_status_today_card_and_games_in_order', async () => {
  await render(<Home />);
  expect(screen.getByText(/오늘 첫 학습을 시작해요/)).toBeTruthy();
  expect(screen.getByText(/오늘 0\/5/)).toBeTruthy();
  const b = screen.getAllByRole('button');
  const order = [/한 판 시작/, /오늘의 낱말/, /오늘의 문제/, /기본 게임/, /가로세로 퍼즐/, /오답노트/, /곳간 꾸미기/]
    .map(n => b.indexOf(screen.getByRole('button', { name: n })));
  expect([...order].sort((x, y) => x - y)).toEqual(order);
  expect(b.filter(x => x.props.accessibilityLabel !== '다람쥐와 인사하기').length).toBeLessThanOrEqual(9); // 다람쥐 터치(디오라마)는 세지 않는다
  expect(screen.queryByText('오늘의 곳간 키우기')).toBeNull();
  expect(screen.queryByText('배치 바꾸기')).toBeNull();
});
test('today_card_entries_navigate', async () => {
  await render(<Home />);
  await fireEvent.press(screen.getByRole('button', { name: /한 판 시작/ }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'normal' } });
  await fireEvent.press(screen.getByRole('button', { name: /오늘의 낱말/ }));
  expect(router.push).toHaveBeenLastCalledWith('/card');
  await fireEvent.press(screen.getByRole('button', { name: /오늘의 문제/ }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'challenge' } });
});
test('word_cell_shows_done_check', async () => {
  mockGame.save.card = { ...mockGame.save.card, day: '2026-12-03' };
  await render(<Home />);
  expect(screen.getByRole('button', { name: /오늘의 낱말 곳간, 풀었어요/ })).toBeTruthy();
});
test('pack_without_cards_hides_word_cell', async () => {
  mockGame.pack = { ...mockGame.pack, cards: [] };
  await render(<Home />);
  expect(screen.queryByRole('button', { name: /오늘의 낱말/ })).toBeNull();
  expect(screen.getByRole('button', { name: /오늘의 문제/ })).toBeTruthy();
});
test('status_line_shows_streak_and_acorns', async () => {
  // save.streak을 오늘까지 4일 연속, freezes 1로
  await render(<Home />);
  expect(screen.getByText(/🔥 4일 연속/)).toBeTruthy();
  expect(screen.getByText(/🌰1/)).toBeTruthy();
});
```

(`save.card`·`save.streak`의 정확한 필드는 `src/data/save.ts`의 `defaultSave()` 모양을 따른다.)

- [ ] **Step 2: Run to verify fail**

Run: `npm.cmd test -- src/components/__tests__/home.test.tsx`
Expected: FAIL — `오늘 첫 학습을 시작해요` 없음 등.

- [ ] **Step 3: Implement `src/app/index.tsx`.**
  - 상태 한 줄: `View accessible` + `accessibilityLabel`(예: `4일 연속, 오늘 2/5개, 도토리 1개`). 연속 0이면 `오늘 첫 학습을 시작해요`. 목표 점은 `●`/`○` 3개(`milestones`), 달성하면 `오늘 목표 달성 ✓`. 도토리는 1개 이상일 때만.
  - `quickAvailable = useMemo(() => pickQuickRound(pack.questions, emptyProgress(), { now: Date.now(), rng: seededRng('availability') }).length > 0, [pack.questions])` — 12/3 이전 홈과 같은 방식.
  - 지금 할 일: `PressableScale`, 기존 `s.primary` 스타일, `homeTodayAction(save, pack, today, quickAvailable)`의 `title`/`sub`, 누르면 `router.push({ pathname: '/play', params })`. `accessibilityLabel={`${title} · ${sub}`}`.
  - 작은 칸 두 개는 지금 할 일과 같은 카드(`paperCard`) 안 아래 줄, `flexDirection: 'row', flexWrap: 'wrap'`, 각 `flexGrow: 1, minWidth: 140`. 낱말 칸 라벨 `오늘의 낱말 ${word}${done ? ', 풀었어요' : ''}`, 글씨는 낱말 + `✓`/`읽고 풀기`. 오늘의 문제 칸은 지금의 `openChallenge`와 문구를 그대로 쓴다.
  - 기본 게임·퍼즐: 한 줄 반반(`flexWrap`, `minWidth: 140`), 크기를 지금보다 줄인다(글씨 18 정도). 기본 게임의 접근성 라벨 `기본 게임 · 10문제 · 하트 3개`(진행 중이면 `이어 하기`)는 유지.
  - 오답노트 행은 `counts.due > 0`일 때 `C.accent` 글씨로 강조. 꾸미기 행은 그대로.
  - 지운다: `showGrowth`·접힘·`XpBar`·`DailyMission` import·`editingBarn`/`BarnEditor`/`배치 바꾸기`. 아래 조건부 링크 두 개는 그대로.
  - 파일 첫 줄 주석을 새 구성으로 고친다.

- [ ] **Step 4: Delete `DailyMission.tsx`, `daily-loop.test.tsx`; 스펙 한 줄 수정.** `grep -rn "DailyMission" src`가 비어야 한다.

- [ ] **Step 5: Run all checks**

Run: `npm.cmd test` → 전부 PASS. `npx.cmd tsc --noEmit` → 오류 없음.

- [ ] **Step 6: 기기 확인** — `run-android` 스킬로 에뮬레이터에서 홈 스크린샷: 기본 글꼴과 시스템 글꼴 크게(가장 큰 값)에서 지금 할 일 버튼이 첫 화면에 보이고, 반반 버튼·작은 칸이 잘리지 않는지. 결과를 보고에 적는다.

- [ ] **Step 7: Commit**

```bash
git add -A src/app/index.tsx src/components docs/superpowers/specs/2026-12-03-barn-interactions-design.md
git commit -m "feat: 홈 '오늘' 카드 — 낱말·가볍게 5문제 복구, 연속·목표 노출, 접힘 제거"
git push
git rev-parse HEAD origin/feat/home-today-card
```
