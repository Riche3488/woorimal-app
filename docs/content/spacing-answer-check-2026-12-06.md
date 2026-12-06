# 띄어쓰기 정답 오류 의심 확인 (2026-12-06)

[작업 목록](spacing-explanation-review.md)의 `split-word` 6건·`long-token` 11건(문항 14개)을 **표준국어대사전 Open API**(`stdict.korean.go.kr/api/search.do`·`view.do`, 2026-12-06 조회)로 확인했다. 키는 웹 저장소 `config/.env.local`의 `STDICT_API_KEY`, 조회 함수는 웹 `scripts/tools/crossword/stdict.mjs`를 썼다. 문항별 판정은 각 묶음 파일의 `note`에도 적었다.

## 결과 요약

| 판정 | 문항 수 | 문항 |
| --- | ---: | --- |
| 정답 고침 필요(띄어쓰기 틀림이 확실) | 2 | spacing:596, spacing:604 |
| 정답 고침 제안(사전에 한 단어로 오름) | 4 | spacing:adapted-166, spacing:970, spacing:732, spacing:846 |
| 정답 맞음(오탐) | 8 | adapted-048, adapted-194, adapted-101, 733, 615, 623, 586, 895 |

오탐은 사전에 오른 긴 낱말(‘붉으락푸르락하다’, ‘뒤치다꺼리하다’)이나 조사 연속(‘여기에서부터만이라도’)이 8음절을 넘어서 생겼다.

## 고칠 문항 (웹 원본)

| 문항 | 파일 | 지금 정답(해당 부분) | 고칠 정답 | 사전 근거 |
| --- | --- | --- | --- | --- |
| spacing:596 | `data/questions/spacing.json` | 그럴듯하게에두르고 | **그럴듯하게 에두르고** | ‘그럴듯하다’ 형용사, ‘에두르다’ 동사 — 다른 단어 |
| spacing:604 | `data/questions/spacing.json` | 고소하게데워냈다 | **고소하게 데워 냈다** (+허용 ‘고소하게 데워냈다’) | ‘데워내다’ 표제어 없음. ‘데우다’ + 보조 용언 ‘내다’(제47항: 원칙 띄움, 붙임 허용) |
| spacing:732 | `data/questions/spacing.json` | 두말 하지 | **두말하지** | ‘두말하다’ 동사(말을 이랬다저랬다 하다). spacing:895는 이미 ‘두말하지’ |
| spacing:846 | `data/questions/spacing.json` | 문전 박대를 | **문전박대를** | ‘문전박대’ 명사 |
| spacing:970 | `data/questions/spacing.json` | 수산 시장에서 / 하루 이틀 | **수산시장에서 / 하루이틀** | ‘수산시장’ 명사. ‘하루이틀’ 명사(하루나 이틀쯤, 짧은 기간), 사전 예문 ‘뭐, 하루이틀 하는 일도 아닌데요.’ |
| spacing:adapted-166 | `data/app-adapted/spacing.json` | 하루 이틀이지 | **하루이틀이지** | ‘하루이틀’ 명사, 위와 같은 쓰임 |

‘하루이틀’은 날수를 하나하나 늘어놓는 뜻(“하루, 이틀 지나”)이면 띄어 쓸 수도 있다. 두 문항은 ‘짧은 기간’ 뜻이라 사전 예문과 같이 붙이는 것을 제안한다. 둘 다 받으려면 원래 꼴을 `answers`에 남겨 두면 된다.

## 함께 발견한 것

| 문항 | 내용 | 할 일 |
| --- | --- | --- |
| spacing:732 | ‘좀더’만 정답. 제46항 허용 꼴이라 원칙 ‘좀 더’로 쓴 사람이 틀린다 | `answers`에 ‘좀 더’ 꼴 추가 |
| spacing:596 | ‘적지 않이’는 사전에 없는 꼴. ‘적잖이’(부사)가 맞다 | 문제 문장 수정(글자가 바뀜) |
| spacing:604 | ‘만두소를 듬뿍 넣은 만두는 떡국을 한소끔 끓이고’ — 뜻이 어색함 | 원문 확인(‘만두로 떡국을’ 또는 ‘만둣국을’ 의도로 보임) |

## 반영 방법

정답 문장을 바꾸는 일이라 해설 도구(`apply`)가 아니라 웹 원본을 직접 고친다. 해설 도구는 작업 목록의 `answers`와 원본이 다르면 해설을 넣지 않으므로, 웹을 고친 뒤 앱에서 `node scripts/spacing-worklist.mjs build --force`로 목록을 다시 만든다(이미 쓴 해설·note는 옮겨진다).

웹 저장소 작업 폴더에는 다른 미커밋 변경이 있으니 `data/questions/spacing.json`·`data/app-adapted/spacing.json`만 골라 커밋하고, `npm.cmd run build`로 배포 관문(`pack-check`)을 통과하는지 본다. 블로그 문항(spacing:5xx~9xx)은 웹 공개 화면에도 나오므로 웹에서도 고쳐진다.

## 반영 기록

| 날짜 | 한 일 |
| --- | --- |
| 2026-12-06 | 위 6문항 정답 고침과 732의 ‘좀 더’ 꼴 추가를 웹 원본에 반영(웹 커밋 `fe49a3a`, 바뀐 파일은 `data/questions/spacing.json`·`data/app-adapted/spacing.json`뿐). origin/master 깨끗한 작업 트리에서 웹 `npm test` 468개 통과, `npm run build`로 만든 앱 묶음이 커밋된 `0ee1f7576d54` 대비 이 6문항만 바뀜(새 묶음 `adbb5ed32d89`). 사이트 배포는 월요일 파이프라인에 맡김. 앱 작업 목록은 `build --force`로 새 정답에 맞춤 |
| — | 남은 것: 596 ‘적지 않이’ → ‘적잖이’, 604 ‘만두는 떡국을’ 문장 확인(글자가 바뀌는 문장 수정이라 따로 결정) |
