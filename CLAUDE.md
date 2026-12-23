# 우리말 곳간 앱 — 작업 안내

웹 문제로 만든 Android 숏폼 퀴즈 앱(Expo SDK 58, TypeScript, expo-router). 구조·명령·빌드는 `README.md`, 기능별 설계는 `docs/superpowers/specs/`, 출시 상태는 `docs/2026-11-20-play-store-release.md`.

## 콘텐츠

- 원본은 웹 저장소 `D:\projects\woorimal_contest`의 `data/*.json`. 이 저장소에서 문제를 고치지 않는다.
- 확실한 문제만 싣는다. 애매하면 웹 `data/app-adapted/exclude.json`에 까닭을 적고 뺀다.
- 기본 문제(기본 게임·유형 연습 등)의 띄어쓰기는 짧은 한 문장만 낸다(`basicQuestions`). 긴 글은 단계 겨루기 11단계부터만.
- 기본 문제는 쉬운 문제(`easy: true`)만 낸다(`easyQuestions`). 어려운 문제는 단계 겨루기에서 낸다.
- 앱 화면에 방송사·프로그램 이름을 보이지 않는다.
- `assets/pack.json`(약 2MB)은 통째로 읽지 않는다. `node -e`로 필요한 부분만 본다.

## 두 저장소가 함께 바뀌는 것

- 묶음 형식: 웹 `scripts/lib/app-pack.mjs`가 정하고 `src/core/types.ts`가 따른다.
- 채점: `src/core/grading.ts`는 웹 `public/scripts/lib/grading.mjs`·`mock.mjs`를 옮긴 것이다. `pack-contract.test.ts`가 둘이 같은지 본다.

## 코드

- 게임 규칙은 `src/core/`의 순수 함수에 두고 테스트를 먼저 쓴다.
- 화면 테스트는 `@testing-library/react-native` 14(비동기: `await render`, `await fireEvent`).
- 광고·계정·서버 쓰기 없음. 예외는 이용자가 직접 보내는 문제 제보뿐이다(`src/data/report.ts`, Firebase 익명 로그인 + Firestore `reports`). 비밀 값을 넣지 않는다.

## 마무리

- PowerShell에서는 `npm.cmd`·`npx.cmd`. 끝내기 전에 `npm.cmd test`와 `npx.cmd tsc --noEmit`을 돌린다.
- 커밋 뒤 push하고 `git rev-parse HEAD origin/main`으로 확인한다.
