import type { NextConfig } from "next";
// Next가 기본으로 메타를 head에 넣어 주는 수집기 목록(페이스북·X·슬랙·왓츠앱·디스코드·네이버 Yeti 등).
// htmlLimitedBots를 주면 이 목록을 통째로 덮어써서 이 값에 이어 붙인다. Next를 올리다 파일이 옮겨지면 빌드가 멈춰 알 수 있다
import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";

const nextConfig: NextConfig = {
  // Docker 이미지용: 실행에 필요한 파일만 .next/standalone에 모은다(서버에서 node server.js로 실행).
  output: "standalone",
  // 공유 미리보기 그림(opengraph-image)이 읽는 한글·한자 글꼴. 코드에서 파일로 읽어서 standalone 출력에 저절로 따라오지 않는다(src/lib/og.tsx)
  outputFileTracingIncludes: {
    "/**/opengraph-image*": [
      "./node_modules/pretendard/dist/public/static/Pretendard-{Bold,ExtraBold}.otf",
      "./assets/fonts/pretendard-jp/PretendardJP-{Bold,ExtraBold}.otf",
    ],
  },
  // 압축은 앞단 Caddy(encode zstd gzip, korleaguer-server deploy/Caddyfile)가 한다. Next가 먼저 gzip으로 누르면
  // Caddy가 다시 누르지 않아 zstd를 받는 브라우저(크롬 등)도 gzip을 받는다(선수 화면 26KB, zstd면 19KB).
  // 사파리·아이폰 앱은 zstd를 몰라 Caddy가 gzip으로 준다. 라즈베리파이의 Node가 압축을 안 해도 되는 덤도 있다.
  compress: false,
  // 공유 미리보기 수집기에는 메타(og:…)를 head에 넣은 완성 HTML을 준다. Next는 보통 메타를 본문 뒤로 흘려 보내서
  // (선수 화면은 약 16만 자 뒤) head만 읽는 수집기는 빈 카드를 만들 수 있다. 기본 목록에 카카오톡(kakaotalk-scrap)·
  // 다음(Daum/·Daumoa)·텔레그램 수집기를 더한다. 카카오톡·다음 앱 안 브라우저(KAKAOTALK, DaumApps)는 걸리지 않는다
  // Next는 이 정규식의 source만 남기고 쓸 때 대소문자 무시를 다시 붙인다(플래그는 넘어가지 않는다)
  htmlLimitedBots: new RegExp(`${HTML_LIMITED_BOT_UA_RE.source}|kakaotalk-scrap|Daumoa|Daum/|TelegramBot`),
  // 모든 응답(화면·정적 파일·사진·서버 함수)에 붙이는 보안 머리글(#527). 관리자 화면이 공개 사이트와 같은 주소라 한 겹 더 둔다.
  // 스크립트 출처를 제한하는 CSP(script-src)는 넣지 않았다. Next가 넣는 인라인 스크립트 때문에 요청마다 값(nonce)을 새로 만들어야 하고,
  // 그러면 화면을 미리 만들어 두지 못한다.
  // 덜어낸 화면의 옛 주소. '내 선수' 화면(/my)은 12-27에 덜었다(#668): 저장해 둔 주소·옛 앱이 열어도 홈이 열린다.
  // 화면을 되살릴 수 있어 브라우저가 기억하지 않는 임시 이동(307)으로 둔다
  redirects() {
    return [{ source: "/my", destination: "/", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // 다른 사이트가 우리 화면을 iframe에 넣어 누르게 하지 못하게 한다. 우리도 iframe을 쓰지 않는다.
          // 앱(웹뷰)은 iframe이 아니라 맨 위 화면이라 걸리지 않는다. X-Frame-Options는 frame-ancestors를 모르는 옛 브라우저용.
          // 나머지 셋(#543)은 화면에 글자가 끼어드는 구멍이 생겼을 때 피해를 줄인다. 출처 목록이 필요 없어 깨질 것이 없다:
          // 플러그인·object를 쓰지 않고(object-src), <base>로 상대 주소의 기준을 바꾸지 못하고(base-uri),
          // 폼을 다른 사이트로 보내지 못한다(form-action. 로그인은 폼이 아니라 링크로 공급자에 간다)
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
          { key: "X-Frame-Options", value: "DENY" },
          // 브라우저가 응답 내용을 보고 종류를 짐작해 스크립트·스타일로 읽지 못하게 한다
          { key: "X-Content-Type-Options", value: "nosniff" },
          // 다른 사이트로 나갈 때 주소 전체가 아니라 출처(https://…)만 넘긴다. 요즘 브라우저 기본값과 같고, 옛 브라우저·웹뷰도 같게 맞춘다
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        // https로 한 번 온 브라우저는 30일 동안 http로 가지 않는다(HSTS, #543). 그 뒤로는 같은 와이파이의 공격자가 http 요청을
        // 가로채지 못한다(한 번도 와 본 적 없는 브라우저의 맨 처음 요청은 막지 못한다). 앞단 Caddy가 https로 받은 요청에만
        // 붙이고(X-Forwarded-Proto), 로컬 주소(localhost, 이름이 .localhost로 끝나는 주소, 127.0.0.1)에는 붙이지 않는다:
        // 브라우저는 이 값을 포트 없이 호스트로 기억해서, localhost에 붙으면 다른 포트의 http 개발 서버가 모두 안 열린다.
        // 하위 주소는 없어 includeSubDomains는 넣지 않았다. 기간은 짧게 시작한다: 이 기간에는 인증서가 깨져도 방문자가 경고를 넘겨 들어올 수 없고,
        // 끄려면 max-age=0을 내보낸 뒤 방문자마다 한 번 다시 와야 한다
        source: "/:path*",
        has: [{ type: "header", key: "x-forwarded-proto", value: "https" }],
        missing: [
          { type: "host", value: "(?:.+\\.)?localhost" },
          { type: "host", value: "127\\.0\\.0\\.1" },
        ],
        headers: [{ key: "Strict-Transport-Security", value: "max-age=2592000" }],
      },
      {
        // 타석 다시 보기 그림(public/atbat/v3, 구장 배경과 타자 스윙 그림). 그림을 다시 뽑으면 폴더 이름(v3)을 올리므로
        // 같은 주소의 내용은 바뀌지 않는다. 한 번 받은 그림은 다시 묻지 않게 한다(타석마다 110~180장을 쓴다).
        source: "/atbat/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // next build·dev가 설치된 Next에 보안 권고가 있으면 알려 주는 범위("latest"면 새 버전마다 알린다).
    // 지금 기본값과 같지만 `next upgrade --agent=security`가 적어 두라고 해서 명시한다(#280).
    // 터미널이 없는 CI·Docker 빌드에서는 알림 때문에 멈추지 않는다.
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
