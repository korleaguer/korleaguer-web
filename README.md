# korleaguer-web — KOR Leaguer 화면

한국 MLB 선수들의 최근 경기 한 줄 기록과 시즌 성적을 보여 주는 Next.js 화면이다.
데이터는 api 서버([korleaguer-server](https://github.com/korleaguer/korleaguer-server), Spring Boot)에서 받는다. 브라우저는 api를 직접 부르지 않고, Next.js 서버가 api를 불러 HTML을 만든다.
선수 사진과 팀 로고는 예외다. 주소(문자열)만 HTML에 넣고, 이미지는 브라우저가 MLB 이미지 서버에서 직접 받는다.

## 실행

```bash
npm install                                   # 처음 한 번
NEXT_TELEMETRY_DISABLED=1 npm run dev         # 개발 서버 → http://localhost:3000
NEXT_TELEMETRY_DISABLED=1 npm run build       # 배포용 빌드
NEXT_TELEMETRY_DISABLED=1 npm run start       # 빌드한 결과 실행
npm run lint
```

api가 꺼져 있어도 화면은 뜬다. 이때는 "데이터 서버에 연결할 수 없습니다" 안내가 나온다.

### 화면 시험(Playwright)

휴대폰 폭(375px)과 앱 큰 글씨(2배)에서 사람이 리뷰에서 되풀이해 찾던 것을 숫자로 재고, 경기 상세 창의 타석 다시 보기가 기록대로 나오는지, 뉴스 탭의 이야기 알약과 검색이 서로 풀리는지, 같은 이야기 기사가 카드 하나로 묶이는지, 검색엔진이 읽는 `/robots.txt`·`/sitemap.xml`·대표 주소가 맞는지 본다(`e2e/`). CI의 '화면 시험' 작업이 PR마다 돌린다.

| 파일 | 보는 것 |
|---|---|
| `layout.spec.ts` | 화면이 가로로 넘치지 않는다 |
| `text-fit.spec.ts` | 큰 글씨에서 카드·아래 창 안 글자가 그 밖으로 나가거나 이웃 글자와 겹치지 않는다(말줄임·두 줄 접힘은 괜찮다) |
| `tap-target.spec.ts` | 작은 단추의 넓힌 44px 누름 영역(`.tap-target`)이 이웃 단추·링크의 보이는 자리를 덮지 않는다. 덮은 곳을 실제로 눌러 이 단추가 눌리면 실패한다 |
| `skeleton.spec.ts` | 로딩 뼈대에서 실제 화면으로 바뀔 때 첫 화면의 첫 카드 위·아래 끝이 8px 넘게 튀지 않는다. 뼈대가 다른 화면은 `FROZEN`에 얼려 두고 고치면 뺀다 |
| `back.spec.ts` | 아래 창이 뒤로 가기로 닫힌다 |

```bash
npx playwright install chromium               # 처음 한 번(브라우저 받기)
NEXT_TELEMETRY_DISABLED=1 npm run build       # 시험은 빌드한 결과를 띄운다
npm run test:e2e                              # 가짜 api(18555)와 웹(3623)을 띄워 시험한다
```

- api는 녹화해 둔 운영 응답(`e2e/api-recording.json`)을 `e2e/mock-api.mjs`가 돌려준다. 공개 화면 데이터만 담는다(로그인 쿠키를 넘기지 않고, 기사 본문은 뺐다).
- 응답 모양이 바뀌었거나 새 화면을 시험에 더하면 다시 녹화한다. 운영 api는 밖으로 열려 있지 않아 ssh 터널로 연다.
  1. `ssh -N -L 18234:<api 컨테이너 주소>:8080 korleaguer-admin`
  2. `RECORD_FROM=http://localhost:18234 node e2e/mock-api.mjs`(녹화 모드로 18555에서 듣는다)
  3. 웹을 `API_BASE_URL=http://localhost:18555`로 띄우고 시험할 화면을 연다. 받은 응답이 녹화 파일에 더해진다.
- 타석 다시 보기 시험이 쓰는 경기 상세(`/api/players/1/games/823471`)는 운영 응답에 서버 코드로 뽑은 공 궤적 기록을 붙이고 하이라이트 사진 주소를 비운 것이다. 다시 녹화하면 운영 응답으로 바뀌므로, 운영에 그 경기의 공 기록이 채워졌는지 보고 녹화한다.
- 녹화는 그날 데이터라 날짜에 따라 화면이 조금 달라질 수 있다. 위치·크기를 숫자로 재고 그림 비교는 하지 않는다(헛실패가 잦다). 다시 녹화해 데이터가 바뀌면 뼈대 시험 숫자도 달라질 수 있다.

## 환경변수

| 이름 | 기본값 | 설명 |
|---|---|---|
| `API_BASE_URL` | `http://localhost:8080` | api 서버 주소. 서버 쪽에서만 읽는다 |
| `NEXT_TELEMETRY_DISABLED` | (없음) | `1`로 두면 Next.js 사용 통계 전송을 끈다. 항상 붙여서 실행한다 |
| `NEXT_PUBLIC_TEAM_LOGOS` | (켬) | `off`로 두면 팀 로고를 쓰지 않고 팀 색 점만 보여 준다. 로고는 MLB 상표라서 공개 전에 허락을 받거나 이 값으로 끈다. `NEXT_PUBLIC_` 값은 빌드할 때 코드에 박히므로, 바꾸면 다시 빌드(`npm run build`)해야 한다 |
| `SITE_URL` | `https://pigeon.ddns.net` | 사이트 주소. 공유 미리보기, 대표 주소(canonical), `/sitemap.xml`, `/robots.txt`에 쓴다. 미리 그려 두는 화면에는 빌드할 때 박히므로 빌드와 실행에 같은 값을 준다. 운영은 저장소 variable `SITE_URL`을 바꾸고 새로 배포한다 |

예: `API_BASE_URL=http://localhost:8089 NEXT_TELEMETRY_DISABLED=1 npm run dev`
로고 끄기: `NEXT_PUBLIC_TEAM_LOGOS=off NEXT_TELEMETRY_DISABLED=1 npm run build`

## 화면

| 주소 | 내용 |
|---|---|
| `/` | 샘플·기록 미수신 안내 띠, 최근 경기(선수당 한 줄), 순위판(타율·홈런), 시즌 성적 표(타자·투수). 이름 옆에 선수 사진, 팀 이름 옆에 팀 로고 |
| `/players` | 선수 목록 카드(사진, 이름, 팀, 포지션·나이·등번호, 시즌 한 줄). `/api/players`와 `/api/home`을 playerId로 합친다 |
| `/players/[id]` | 선수 사진·이름·팀 로고, 정보 칸(포지션, 등번호, 나이, 키·몸무게, 투타, MLB 데뷔, 출생지, 한국 시절), MLB 공식 페이지 링크, 시즌 요약, 경기 기록(월 달력: 달 알약 → 날짜 칸 → 고른 날 경기 줄, 날짜를 누르면 상세 창: MLB 하이라이트·타석별 기록·공 영상, `?game=경기번호`로 바로 열림) |

- 데이터는 요청마다 api에서 새로 받는다(캐시하지 않음).
- 다크 모드는 기기 설정을 따르고, 머리글 단추로 직접 바꿀 수 있다.
- 사진이 없거나 안 뜨면 팀 색 동그라미 + 이름 첫 글자로, 로고가 없거나 안 뜨면 팀 색 점으로 대신한다.
- 상단 메뉴(홈, 선수)는 지금 보는 화면을 `aria-current`로 표시한다. 선수 페이지(`/players/1`)에서는 "선수"가 하위 화면(`aria-current="true"`)으로 표시된다.

## 앱(웹뷰) 안에서

iOS·안드로이드 앱([korleaguer-app](https://github.com/korleaguer/korleaguer-app), Expo)은 이 웹을 웹뷰로 띄운다. 앱은 문서를 그리기 전에 `<html data-app="ios|android">`를 붙이고, User-Agent 끝에 `KORLeaguerApp/<버전> (<기기>)`를 덧붙인다.

- `in-app:` Tailwind 변형(`globals.css`)은 앱 안에서만 켜진다. 예: 위쪽 메뉴는 `in-app:hidden`(앱 아래 탭이 대신한다).
- `in-ios-app:`은 아이폰 앱에서만 켜진다. 아이폰 앱의 아래 탭 막대는 웹 위에 떠 있고 `env(safe-area-inset-bottom)`에 그 높이가 들어가지 않아서, 화면 아래에 붙은 창(`position: fixed`)은 탭 막대 높이만큼 아래 여백을 더 준다. 창 아래 여백은 CSS 변수 `--screen-bottom-inset` 하나로 쓴다(브라우저·안드로이드 앱은 홈 표시줄 안전 영역, 아이폰 앱은 `--app-tab-bar`). 예: 경기 상세 창 `pb-[calc(var(--screen-bottom-inset)+1rem)]`. 화면 코드에 `safe-area-inset-bottom`이나 탭 막대 높이 84px을 따로 적으면 lint가 막는다. 높이는 CSS 변수 `--app-tab-bar`(화면 아래 끝부터, 홈 표시줄 포함) 하나다. 앱이 실제 높이를 `<html>` style에 넣고, 넣지 않은 옛 앱은 `globals.css`의 기본값 84px을 쓴다(앱 웹뷰 안에서는 `env(safe-area-inset-bottom)`이 0이라 84px이 홈 표시줄까지 덮는다). 스크립트에서는 `lib/app.ts`의 `iosTabBarHeight()`로 잰다.
- 앱 안인지는 `lib/app.ts`의 `isInApp()`·`isIosApp()`(그리는 중이면 `useInApp()`)으로 본다. `<html data-app>`을 직접 찾지 않는다.
- 화면을 덮는 창(모달: 경기 상세·거론 구단 창)은 `lib/useModalDialog.ts`의 `useModalDialog(dialogRef)`로 연다. 모달로 열고(`showModal`) 뒤 페이지 스크롤을 잠그고, `lib/app.ts`의 `useAppModal(dialogRef)`로 창이 열려 있는 동안 앱에 `{type:"modal", open:true}`, 창이 닫히거나 지워지면 `false`를 보낸다. 앱은 그동안 아이폰 왼쪽 끝 밀어 닫기와 아래 탭 누름을 막는다(창 대신 뒤 화면이 닫히지 않게).
- 앱에는 브라우저의 뒤로 버튼이 없어서, 탭 첫 화면(`/`·`/players`)이 아닌 화면(선수 페이지 등)의 머리글 왼쪽에 '뒤로' 버튼을 둔다(`components/AppBackButton.tsx`, 앱 안에서만 보임). 돌아갈 기록이 없으면 선수 목록이나 홈으로 간다.
- 앱 안에서는 로고를 누를 수 없다(`in-app:pointer-events-none`). 홈은 앱 아래 '홈' 탭이 맡고, 다른 탭에서 로고로 홈을 열면 탭 표시와 화면이 어긋난다.
- 앱 안에서는 누를 때 회색 번쩍임, 길게 눌러 뜨는 메뉴, 글자 선택을 끈다(입력칸 제외). 화면 확대는 앱이 막는다.
- 앱 이벤트(`window`의 `korleaguer:app`, `components/AppBridge.tsx`): 다른 탭에 다녀오면 `{type:"focus"}` → `router.refresh()`로 최신 데이터(스크롤 유지). 보고 있는 탭을 또 누르면 `{type:"tab-root", path}` → 그 탭 첫 화면이면 맨 위로, 아니면 첫 화면으로.
- 앱이 React보다 먼저 `<html>` 속성을 바꾸므로 `<html>`에 `suppressHydrationWarning`을 둔다.
- 일반 브라우저에서는 위 동작이 하나도 켜지지 않는다.

## 공개 전 점검

- 공식 선수 사진·팀 로고(MLB 이미지 서버)는 허락을 받았는지 확인한다. 허락이 없으면 로고는 `NEXT_PUBLIC_TEAM_LOGOS=off`로 끄고 다시 빌드한다. 선수 사진은 api가 주는 `photoUrl`을 비우면 쓰이지 않는다.
- 바닥글의 권리 문구("선수 사진과 팀 로고의 권리는 MLB와 각 구단에 있습니다.")를 유지한다.

## 배포

develop에 병합되면 Actions(`.github/workflows/deploy.yml`)가 검사와 이미지(`Dockerfile`, Next.js `standalone` 출력,
GHCR `ghcr.io/korleaguer/korleaguer-web:sha-<커밋>`)를 동시에 만들고 → SSH로 서버(pigeon.ddns.net)에 접속해 새 컨테이너로 바꾸기(끊김 없이, 새 것이 정상이 안 되면 옛 것 유지) →
공개 주소의 `/healthz`가 그 커밋을 주는지 확인까지 알아서 한다(지속 배포, 버전 번호 없이 커밋 해시로 구분).
PR에서 검사를 통과한 코드와 병합한 코드가 똑같으면 검사를 다시 돌리지 않는다. 배포 차례가 왔을 때 develop에 더 새 배포 대상 커밋이 있으면 그 커밋이 함께 내보내므로 건너뛴다(최신만 배포).
서버 구성(Caddy·web·api·MySQL), 처음 준비, 되돌리기는 korleaguer-server 저장소의 `deploy/README.md`.

- 서버에서는 `API_BASE_URL=http://api:8080`(Docker 내부망)으로 API를 부른다. 브라우저는 API를 직접 부르지 않는다.
- 컨테이너 헬스체크는 `/healthz`(API 상태와 상관없이 웹 서버가 떠 있으면 200, 본문은 `ok 1a2b3c4`처럼 배포한 커밋. 개발 서버는 `ok dev`).
- 팀 로고를 끄려면 저장소 Actions variable `NEXT_PUBLIC_TEAM_LOGOS`를 `off`로 두고 다음 병합으로 새로 배포한다. 빌드할 때 박히는 값이라 수동 재배포(롤백)만으로는 바뀌지 않는다.

```bash
docker build -t korleaguer-web:local .   # 이미지만 만들어 보기
```

## 구조

```
src/
├── app/                      화면(라우트)
│   ├── layout.tsx            공통 틀: 머리글, 바닥글, 기본 <title>
│   ├── page.tsx              홈 (/)
│   ├── players/page.tsx      선수 목록 (/players)
│   ├── players/[id]/page.tsx 선수 페이지, <title> 생성
│   ├── not-found.tsx         없는 주소 (404)
│   ├── error.tsx             예상 못 한 오류 안내
│   └── globals.css           색(라이트/다크)과 Tailwind 설정
├── components/               화면 조각
│   ├── home/                 최근 경기, 순위판, 시즌 성적 표
│   ├── players/              선수 목록의 카드
│   ├── player/               선수 머리, 시즌 요약, 경기 기록, 경기 상세 창(타석 다시 보기)
│   └── *.tsx                 여러 화면이 같이 쓰는 조각(띠, 카드, 표 칸, 승패 표시, 선수 사진, 팀 로고, 상단 메뉴 등)
└── lib/
    ├── api.ts                서버 응답 타입 별칭 + 응답 다듬기 + api 호출 함수
    ├── api-schema.d.ts       서버 명세에서 자동으로 만든 응답 타입(손으로 고치지 않는다)
    ├── format.ts             숫자·날짜 표시(.276, 4.76, 9월 27일(일) 05:05). 값이 없거나 이상하면 "-"
    ├── stats.ts              순위·1위 계산
    ├── atbat.ts              타석 다시 보기 계산(공 궤적·타구 길, 어느 타자 그림을 쓸지)
    ├── atbatCamera.ts        타석 다시 보기의 타구 화면 카메라(공을 따라가는 고개와 줌)
    ├── teams.ts              팀 색·팀 로고 주소(팀 약어 teamAbbr 기준)
    └── useImageFailed.ts     사진·로고가 안 뜬 것을 알아내는 훅 (client 컴포넌트 전용)
```

`public/atbat/v3/`는 타석 다시 보기가 쓰는 그림이다(구장 배경과 타자 스윙 장면, 약 31MB). 사진이 아니라 `scripts/atbat/render.mjs`가 셰이더로 그린 것이고, CI에서는 만들지 않아 저장소에 둔다.

- 다시 만들기: `node scripts/atbat/render.mjs`(전부, 약 20분. 유니폼 한 벌에 약 4분) · `node scripts/atbat/render.mjs bg`(배경만) · `node scripts/atbat/render.mjs sf51 plain`(그 유니폼만). GPU가 있는 맥의 Chrome이 필요하다.
- 그림이 바뀌면 폴더 이름(`v3`)을 올린다. 브라우저가 이 주소를 1년 동안 다시 묻지 않게 해 두었다(`next.config.ts`). 스크립트의 `OUT`과 `src/lib/atbat.ts`의 `ASSETS`를 함께 고친다. 새 이름의 그림을 더하기만 할 때는 올리지 않아도 된다.
- 타구 화면의 구장(`wide-*.webp` · `far-*.webp`)은 카메라 자리 하나에서 둘러본 파노라마다. 카메라 자리나 그림이 덮는 범위를 바꾸면 `render.mjs`와 `src/lib/atbatCamera.ts`에 같은 값을 넣고 배경을 다시 뽑는다.
- 어느 순간의 장면을 뽑을지(`SWING_TIMES` · `TAKE_STEPS`)는 `node scripts/atbat/times.mjs`가 고른다. 화면에서 이웃한 두 장 사이가 화면 한두 장(1/60초)이 되게 잡는다. 자세나 화면의 빠르기(`atBatStage.ts`의 `SLOW` · `RELEASE`)를 바꾸면 다시 돌려, 나온 값을 `render.mjs`와 `src/lib/atbat.ts`에 똑같이 넣고 유니폼 다섯 벌을 모두 다시 뽑는다.
- 타자 자세(`scripts/atbat/lib/pose.cjs`)는 [Driveline OpenBiomechanics Project](https://github.com/drivelineresearch/openbiomechanics)의 타격 모션캡처([CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/))를 고쳐 만든 값이다. 그래서 자세 값과 타자 그림은 비상업 · 출처 표시 · 같은 조건으로 공유를 따르고, 자료 원본은 저장소에 두지 않는다. 프로 스포츠 조직과 금융 분석 회사 관련자는 이 자료를 쓰지 못한다는 조건도 붙어 있다.
- 선수가 팀을 옮기거나 새 선수가 오면 스크립트의 `UNIFORMS`에 유니폼(색·이름·번호)을 더해 그 벌을 만들고, `src/lib/atbat.ts`의 `UNIFORMS`에 선수 이름과 팀을 적는다. 적지 않은 선수는 이름 없는 회색 유니폼으로 나온다.

API 응답 모양은 서버 저장소의 명세 파일(`openapi.json`, 서버 테스트가 코드와 같은지 확인한다)에서 만든다.
`openapi/server.json`이 그 사본이고, `src/lib/api-schema.d.ts`는 거기서 만든 타입이다. `src/lib/api.ts`의 타입은 모두 그 별칭이다.

- 서버 응답이 바뀌면: `npm run api:sync`(서버 develop의 명세를 받아 타입을 다시 만든다) → 타입 검사가 깨진 곳을 고친다.
- CI는 생성 타입이 명세 사본과 같은지 보고, PR마다 서버 develop의 최신 명세로도 타입 검사를 한다. 서버가 웹이 쓰는 필드를 바꾸면 여기서 깨진다.
- 서버가 null이 될 수 있다고 적은 필드는 타입에 `| null`이 붙는다. 그 밖의 필드는 서버가 null이 아니라고 약속한 것이다.

같은 파일의 보정 함수는 링크로 쓸 수 없는 주소를 걸러 내고, 숫자가 아닌 값을 빈 값으로 바꾼다.
문장(한 줄 기록, 경기 상태, 포지션 번역)은 api가 만들고 web은 그대로 보여 준다.

## 알려진 한계

- 없는 선수(`/players/999`)도 HTTP 상태는 200이다. 화면은 스트리밍으로 그려져서, 선수가 없다는 걸 알 때는 이미 200을 보낸 뒤다. 대신 "찾는 페이지나 선수가 없습니다" 안내와 `noindex` 메타 태그를 넣는다. 어느 화면에도 맞지 않는 주소(`/abc`)는 404다.
- 같은 이유로 일반 브라우저에서는 `<title>`이 본문 쪽으로 늦게 붙는다. 검색 봇에게는 Next.js가 `<head>`에 넣어 준다.
- 팀 색과 로고는 30개 팀 약어 표로만 찾는다. 표에 없는 약어면 회색 점이고 로고는 없다.
- 사진·로고 주소가 틀리거나 막히면(404, 광고 차단 등) 대체 모양으로 바뀐다. 이미지 서버를 우리가 확인하지 않으므로, 실제로 뜨는지는 브라우저로 직접 봐야 한다.

## 참고

- Next.js 16은 Cache Components가 켜져 있다(`next.config.ts`). api 호출 함수는 `connection()`을 먼저 불러, 빌드 때가 아니라 요청이 올 때 실행된다.
- 선수 사진·팀 로고는 `<img>`로 브라우저가 직접 받는다(`next/image`를 쓰지 않아서 우리 서버가 대신 받아 오지 않는다). 외부 글꼴은 쓰지 않고, 글꼴은 기기에 깔린 한글 글꼴을 쓴다.
