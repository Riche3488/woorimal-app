# 우리말 곳간 앱 (Android)

웹사이트 [우리말 곳간](https://woorimal-contest.co.kr)의 문제로 만든 숏폼 퀴즈 앱. 기본 게임은 제한 시간 안에 쉬운 문제 5개를 풀고, 단계 겨루기는 15단계 20문제에 도전해 세 번 틀리면 끝난다. 학습 기록은 기기에 저장되며 인터넷 없이도 풀 수 있다. 이용자가 문제를 직접 제보하면 제보 내용과 익명 번호가 전송된다.

- 설계: [docs/superpowers/specs/2026-11-19-woorimal-app-design.md](docs/superpowers/specs/2026-11-19-woorimal-app-design.md)
- 기본 게임은 유형별로 처음 푸는 문제끼리, 이미 푼 문제끼리 해설이 있는 문제를 우선한다. 단계 겨루기 결과는 단계별 ○·✕, 푼 문제의 정답 수, Google Play 링크와 함께 공유할 수 있다. [단계 겨루기·기본 게임 설계](docs/superpowers/specs/2026-12-23-stages-15-basic-5-design.md)
- 오늘의 문제는 저장된 판을 이어서 풀고 결과를 공유할 수 있다. [오늘의 문제 설계와 현재 동작](docs/superpowers/specs/2026-11-19-daily-challenge.md)
- 공부 기능('모르겠어요'=오답 처리, 오답노트(복습할 문제·⭐ 담은 문제·외운 문제), 간격 복습 1→3→7일·세 번 맞히면 외움, 기록 화면에서 유형별 연습): [docs/superpowers/specs/2026-11-19-study-notebook.md](docs/superpowers/specs/2026-11-19-study-notebook.md)
- 학습 목표는 하루에 서로 다른 학습 항목 5개다. 1·3·5개를 채울 때마다 홈에 표시하며, 유효한 퀴즈 답안과 퍼즐·카드 학습을 합산한다. [학습 경험 검증](docs/player-experience-validation.md)
- 알림 권유·다시 부르는 알림·Play 리뷰 요청(2026-12-16): [docs/superpowers/specs/2026-12-16-reminder-offer-review-design.md](docs/superpowers/specs/2026-12-16-reminder-offer-review-design.md)
- 운영 계획(비공개 테스트 관찰·의견 응답 기준·콘텐츠 운영·운영 리듬): [docs/2026-12-01-operations-plan.md](docs/2026-12-01-operations-plan.md)
- 웹사이트 앱 설치 배너·소개 페이지 구성안: [docs/web-app-install.md](docs/web-app-install.md)
- 서비스 고도화 계획(출시 마무리 → 콘텐츠 깊이 → 학습 경험 넓히기 → 원칙 너머 결정, 단계별 넘어가는 조건): [docs/2026-12-06-service-roadmap.md](docs/2026-12-06-service-roadmap.md)
- 가로세로 퍼즐 늘리기(2026-12-10, 36판·조합 퍼즐 어려움 단계·웹 판 만들기 도구 `crossword-from-pack.mjs`·`crossword-resize.mjs`·쉬운 낱말 목록 `config/crossword-too-easy.txt`): [docs/superpowers/specs/2026-12-10-crossword-more-design.md](docs/superpowers/specs/2026-12-10-crossword-more-design.md)
- 디자인(한지 디오라마): 가이드 [docs/design/art-direction.md](docs/design/art-direction.md), 자산 목록·크레딧 [docs/design/assets.md](docs/design/assets.md)
- 2026-12-31 점검에서 재현한 문제와 검증 범위는 [코드 리뷰](docs/2026-12-31-repository-review.md)에 기록했다.

## 구조

| 경로 | 용도 |
| --- | --- |
| `src/core/` | 화면과 분리한 게임 규칙(채점·제한 시간·하트·출제·성장·묶음 검사). Jest로 검증 |
| `src/data/` | 기기 저장(AsyncStorage), 문제 묶음 캐시(expo-file-system), 기기 알림 예약, 이용자가 누른 문제 제보 전송 |
| `src/state/` | `GameProvider`의 묶음·저장 관리, `usePlaySession`의 진행 상태·시간·중간 저장 |
| `src/app/` | 화면(expo-router): 홈·게임·결과·기록·오답노트·설정 |
| `src/components/` | 게임 화면과 작은 조각들 |
| `assets/pack.json` | 앱에 내장하는 문제 묶음 (`npm.cmd run sync-pack`으로 갱신) |

퀴즈는 시작할 때 문항·보기 순서·규칙을 세션에 저장한다. 답을 제출할 때 문제 기록과 학습 목표를 반영하고, 판을 완료할 때 낱알을 지급하며 최근 결과를 남긴다. 진행 중인 판을 이어서 풀 때는 저장된 문항과 남은 시간을 쓴다.

## 문제 묶음

콘텐츠 원본은 웹 저장소 `D:\projects\woorimal_contest`의 `data/*.json`이다. 이 저장소에서 문제를 고치지 않는다.

1. 웹 저장소에서 `npm.cmd run build` → `public/app/pack.json` 생성
2. 웹을 배포하면 앱은 시작할 때 내장 묶음 또는 캐시로 먼저 열리고, 화면을 띄운 뒤 `https://woorimal-contest.co.kr/app/version.json`을 확인한다. 내려받은 묶음은 다음 새 퀴즈를 시작할 때 또는 앱을 다시 열 때 쓴다.
3. 앱에 내장할 묶음을 바꾸려면 이 저장소에서 `npm.cmd run sync-pack`

문제마다 출처 라벨(`kbs` / `original` / `blog` / `adapted`)이 있다.

- **저작권 대응(KBS 문제 재가공)**: 웹 저장소 `config/app-pack.json`의 `adaptKbs: true`(현재 켜짐)면 앱 묶음에는 방송 문장이 들어가지 않는다. 방송 문제에서는 정답 낱말만 가져오고, 문제 문장은 표준국어대사전 뜻풀이(`data/app-adapted/dict.json`)나 새로 쓴 띄어쓰기 문장(`data/app-adapted/spacing.json`)으로 다시 만든다(`adapted`). 다시 만들 수 없는 형식(번호 고르기, 대화문, 음절 조합, 보기 고르기 등)은 뺀다. 웹 공개 빌드는 그대로다. 규칙은 웹 `scripts/lib/app-adapt.mjs`에 있다.
- 앱 화면에는 방송사·프로그램 이름을 보이지 않는다(2026-12-17 결정). 웹 빌드 관문(`pack-check.mjs`의 `broadcast-name`)이 그런 글이나 `kbs` 문제가 든 묶음을 막고, 문제 신고 글에서는 번호의 `kbs-`를 뺀다. 설정 화면에는 "뜻풀이: 국립국어원 표준국어대사전(CC BY-SA 2.0 KR)"을 늘 표시한다.
- 원격 묶음 안전장치(`src/core/pack.ts`): 형식·유형·출처·키 중복 검사, `minApp`(새 앱이 필요한 묶음) 거절, 지금 묶음보다 오래된 묶음 거절, 문제 수가 절반 아래로 줄면 거절(웹 `config/app-pack.json`의 `shrink: true`로 일부러 줄인 경우는 허용). 앱 업데이트로 내장 묶음이 더 새것이면 내려받아 둔 묶음 대신 내장 묶음을 쓴다.
- 웹 쪽 배포 관문(웹 `scripts/lib/pack-check.mjs`): 웹 빌드가 정답·보기·힌트·채점 불일치, 문제 수 급감을 막고 지난 묶음과의 차이를 보고한다.
- 앱 시나리오 검사(`src/__tests__/app-scenarios.test.tsx`): 실제 `_layout`·화면·`GameProvider`·내장 묶음으로 앱 전체를 메모리 안에서 띄우고, 테스트 모드 버튼으로 문제를 풀며 메뉴 이동·한 판·하트 소진·껐다 켜고 이어 하기·판 끝내기·레벨업 결과 왕복·깨진 저장·설정 유지·퍼즐·연속 학습을 확인한다. 도구는 `src/test-utils/app-harness.tsx`(expo-router의 `renderRouter`는 부를 때마다 가짜 타이머를 새로 깔아 재시작 시나리오가 멈추므로 쓰지 않는다).
- 두 저장소 약속 검사(`src/core/__tests__/pack-contract.test.ts`): 묶음을 앱이 받아 정답으로 풀 수 있는지, 앱 `grading.ts`가 웹 `grading.mjs`·`mock.mjs`와 같은 답을 내는지 본다. 로컬은 내장 묶음과 옆 폴더의 웹 저장소를 쓴다. 웹 채점 모듈이 없으면 채점 일치 검사만 건너뛴다. CI(`.github/workflows/check.yml`)는 push·PR·수동 실행과 매일 한국 시간 오전 9시에 배포된 묶음과 채점 모듈을 받아 검사한다. 다른 묶음은 `PACK_CONTRACT_FILES`(쉼표 구분), 다른 웹 모듈 폴더는 `WEB_LIB_DIR`로 준다.

## 실행과 검사

```powershell
npm.cmd install
npm.cmd test            # Jest
npx.cmd tsc --noEmit    # 타입 검사
npm.cmd run start:android                  # = APP_VARIANT=development expo start --android. 기기가 LAN으로 개발 서버에 닿을 때
npm.cmd run start:android -- --localhost   # USB 연결 기기(adb reverse)로 붙을 때
```

`npm.cmd run android`는 Metro만 띄우는 명령이 아니라 `expo run:android`, 곧 네이티브 개발 빌드(수 분, JDK·Android SDK 필요)다. JS만 다시 열 때는 `npm.cmd run start:android`를 쓴다.

`expo start`는 네이티브 빌드를 하지 않는다. Metro를 띄워 기기에 설치된 **개발 빌드**(expo-dev-client)로 JS를 열고, `src/` 수정은 저장하면 바로 반영된다(Fast Refresh). 테스트는 따로 `npm.cmd test`로 돌린다.

개발 빌드는 처음 한 번, 그리고 네이티브 모듈을 더하거나 `app.json` 플러그인·권한을 바꿨을 때만 다시 만든다.

```powershell
npm.cmd run android                                                      # = APP_VARIANT=development expo run:android. 로컬 빌드(JDK·Android SDK 필요), 에뮬레이터에 설치
npx.cmd eas-cli build -p android --profile development                   # 또는 EAS에서 개발 빌드 APK
```

EAS `development` 프로필과 npm 스크립트 `start`·`android`·`start:android`(`scripts/expo-dev.mjs`)는 `APP_VARIANT=development`로 돌아서 패키지 이름이 `kr.co.woorimalcontest.app.dev`, 앱 이름이 "우리말 곳간 (개발)", 스킴이 `woorimal-dev`가 된다(`app.config.js`). 그래서 Play 테스트·스토어 앱과 한 기기에 함께 설치되고 저장 기록도 따로 간다. `npx.cmd expo ...`를 직접 부르면 변수가 빠져 스토어 패키지 이름으로 빌드되니(서명이 달라 설치 실패, 지우면 그 기기의 기록이 사라짐) npm 스크립트를 쓴다. 예전에 변수 없이 만든 `android/`가 남아 있으면 `npx.cmd expo prebuild --clean`(변수 포함: `node scripts/expo-dev.mjs prebuild --clean`)으로 다시 만든다.

스토어·preview 빌드는 expo-dev-client가 넣는 `exp+woorimal-app` 스킴을 빼고 `woorimal`만 둔다(개발 실행기 네이티브 코드는 릴리스에서 원래 빠진다).

`expo run:android`에는 JDK가 필요하다. 따로 설치하지 않았다면 Android Studio에 든 JDK를 쓴다(`$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"`). 만들어진 `android/`는 커밋하지 않는다(`.gitignore`). `adb`가 응답하지 않는다는 오류가 나면 `adb kill-server` 뒤 `adb start-server`로 다시 띄운다. Expo Go로도 열 수는 있지만(`expo start`에서 `s`로 전환) Expo Go에는 `expo-notifications`가 쓰는 네이티브 모듈이 없어 학습 알림이 꺼진다(`src/data/reminder.ts`).

## Android 빌드

```powershell
npx.cmd eas-cli login
npx.cmd eas-cli build -p android --profile development  # 개발 빌드 APK(expo-dev-client)
npx.cmd eas-cli build -p android --profile preview      # 설치용 APK
npx.cmd eas-cli build -p android --profile production   # Play 스토어용 AAB
```

`versionCode`는 EAS 서버가 관리한다(`appVersionSource: remote`, production 빌드마다 자동 증가). 사용자에게 보이는 버전은 `app.json`의 `version`을 올린다. 출시 점검과 할 일: [docs/2026-11-20-play-store-release.md](docs/2026-11-20-play-store-release.md), 새 버전 배포 시 정책·콘솔 점검표: [docs/release-policy-checklist.md](docs/release-policy-checklist.md)

패키지 이름 `kr.co.woorimalcontest.app`. 아이콘·스플래시는 다람쥐 캐릭터(만든 방법: `docs/design/assets.md`).

## 테스트 모드 (답을 몰라도 기능 확인)

설정 화면 맨 아래 "문제 N개 · 묶음 …" 줄을 7번 누르면 "테스트 모드" 스위치가 나타난다. 켜면 게임 화면에 정답과 **정답 제출 / 오답 제출 / 시간 초과로 넘기기** 버튼이 생기고, 설정에 **기록 초기화**(낱알·레벨·문제 기록 삭제, 설정 유지)가 생긴다. 개발 실행(`__DEV__`)과 preview 빌드(`eas.json`의 `EXPO_PUBLIC_TEST_MODE=1`)에서만 열리고, Play용 production 빌드에서는 7번 눌러도 나타나지 않는다(`src/core/app-info.ts`). 기본값은 꺼짐이다. 정답·오답 입력은 `src/core/testmode.ts`이며, 묶음의 모든 문제가 정답 입력으로 맞고 오답 입력으로 틀리는지 테스트가 검사한다.
