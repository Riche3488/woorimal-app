# 웹사이트 앱 설치 배너와 소개 페이지 구성안

우리말 곳간 웹 홈에서 Android 앱을 발견하고, 바로 설치하거나 기능을 살펴볼 수 있게 한다. 적용 대상은 `D:\projects\woorimal_contest`다.

## 방문 흐름

| 출발점 | 동작 | 목적지 |
| --- | --- | --- |
| 웹 홈 배너 | Google Play에서 설치 | [우리말 곳간 Play 스토어](https://play.google.com/store/apps/details?id=kr.co.woorimalcontest.app) |
| 웹 홈 배너와 푸터 | 앱 소개 | `/app/index.html` |
| 앱 소개 | Google Play에서 설치 | [우리말 곳간 Play 스토어](https://play.google.com/store/apps/details?id=kr.co.woorimalcontest.app) |
| 앱 소개 | 웹에서 5문제 풀기 | `/quiz.html?type=intro&from=direct` |
| 앱 소개 푸터 | 앱 개인정보처리방침 | `/app/privacy.html` |
| 앱 결과 공유 글 | 링크 열기 | [우리말 곳간 Play 스토어](https://play.google.com/store/apps/details?id=kr.co.woorimalcontest.app) |

## 웹 홈 배너

`public/index.html`의 시작 버튼과 ‘어떻게 이용하나요?’ 안내 다음, 학습 바로 가기 위에 한 장의 카드로 배치한다. 웹의 ‘가볍게 5문제 풀기’를 첫 화면의 주 버튼으로 둔다. 배너는 기기 종류에 관계없이 같은 위치에 표시하고 작은 화면에서는 문구와 링크가 자연스럽게 줄바꿈되게 한다.

- 제목 **Android에서 우리말 곳간**
- 본문 **쉬운 우리말 5문제부터 15단계 겨루기까지. 인터넷 없이도 풀 수 있어요.**
- 주 링크 **Google Play에서 설치**, 보조 링크 **앱 소개**

```html
<section class="app-install" aria-labelledby="app-install-title">
  <h2 id="app-install-title">Android에서 우리말 곳간</h2>
  <p>쉬운 우리말 5문제부터 15단계 겨루기까지. 인터넷 없이도 풀 수 있어요.</p>
  <div class="app-install-links">
    <a href="https://play.google.com/store/apps/details?id=kr.co.woorimalcontest.app">Google Play에서 설치</a>
    <a href="/app/index.html">앱 소개</a>
  </div>
</section>
```

`public/assets/site.css`의 색과 카드 스타일에 맞춘다. 링크는 기본 `<a>`로 연결하고 키보드 초점 표시와 44px 이상의 누름 영역을 준다. 푸터에는 ‘앱 소개’를 텍스트 링크로 넣는다.

## 앱 소개 페이지

`public/app/index.html`에 아래 순서로 구성한다. 제목과 첫 설치 링크는 이미지보다 위에 둔다.

1. **우리말 곳간 Android 앱** · “헷갈리는 맞춤법과 띄어쓰기를 하루 5문제로 익혀요.” 아래에 ‘Google Play에서 설치’와 ‘웹에서 5문제 풀기’를 배치한다.
2. **기본 게임 5문제** · “쉬운 문제를 풀고 해설로 이유를 확인해요.”
3. **15단계 겨루기** · “세 번 틀리기 전까지 도전해요.”
4. **오프라인 학습** · “인터넷 연결 없이 풀고, 학습 기록을 기기에 남겨요.”
5. 앱 개인정보처리방침과 웹 홈 링크를 푸터에 둔다.

홈과 단계 화면은 앱 저장소의 `docs/store/screenshot-1-home.png`, `docs/store/screenshot-2-stages.png`로 보여 준다. 웹에는 `public/assets/app/`에 최적화한 이미지를 둔다. 이미지 크기를 명시하고 두 화면을 설명하는 대체 텍스트를 붙인다.

## 구현과 확인

1. 웹 저장소에서 홈과 소개 페이지, CSS 및 이미지를 추가한다. 소개 페이지에 `<!-- site-meta -->` 구간을 두고 `scripts/build.mjs`의 `STATIC_PAGES`와 사이트맵 목록에 `app/index.html`을 등록한다. 대표 URL은 `https://woorimal-contest.co.kr/app/index.html`이다.
2. `npm.cmd test`, `npm.cmd run build`, `npm.cmd run check:browser`로 현재 Firebase Hosting에 쓰는 `public/` 빌드를 확인한다. 브라우저 검사에는 홈 배너와 푸터의 링크, 소개 페이지 응답과 개인정보처리방침 링크를 포함한다.
3. 모바일·데스크톱 화면에서 홈의 첫 학습 버튼과 배너 순서, 링크의 줄바꿈과 키보드 이동을 확인한다. Android에서 설치 링크가 **우리말 곳간** Play 스토어 상세를 열고, iOS·데스크톱에서도 소개 페이지의 ‘웹에서 5문제 풀기’가 동작하는지 확인한다.
4. 배포 후 `/app/index.html`, `/app/privacy.html`, `/app/version.json`, `/app/pack.json`이 모두 열리는지 확인한다. 제한 배포 후보인 `dist/release/`에 이 화면을 포함할 때는 해당 빌더의 파일 목록과 링크 검사에도 소개 페이지와 필요한 자산을 등록한다.
