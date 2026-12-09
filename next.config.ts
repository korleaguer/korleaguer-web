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
  // 스크립트 출처를 제한하는 CSP(script-src 등)와 HSTS는 깨질 범위가 넓어 여기 넣지 않았다.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // 다른 사이트가 우리 화면을 iframe에 넣어 누르게 하지 못하게 한다. 우리도 iframe을 쓰지 않는다.
          // 앱(웹뷰)은 iframe이 아니라 맨 위 화면이라 걸리지 않는다. X-Frame-Options는 frame-ancestors를 모르는 옛 브라우저용
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          // 브라우저가 응답 내용을 보고 종류를 짐작해 스크립트·스타일로 읽지 못하게 한다
          { key: "X-Content-Type-Options", value: "nosniff" },
          // 다른 사이트로 나갈 때 주소 전체가 아니라 출처(https://…)만 넘긴다. 요즘 브라우저 기본값과 같고, 옛 브라우저·웹뷰도 같게 맞춘다
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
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
