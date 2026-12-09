import { NextResponse } from "next/server";
import { redeemAppLoginCode } from "@/lib/account";
import { LOGIN_MARK_COOKIE, LOGIN_MARK_MAX_AGE } from "@/lib/loginMark";

/** 서버가 만드는 앱 로그인 코드 모양(base64url 43자). 다른 값은 api에 묻지 않는다 */
const CODE = /^[A-Za-z0-9_-]{43}$/;
/** 앱이 로그인을 시작할 때 만든 비밀 값(PKCE verifier, RFC 7636: 43~128자). 서버가 코드를 그 앱에만 묶는다(korleaguer-web#497) */
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;

/**
 * 앱 로그인 마무리(korleaguer-web#491). 앱은 카카오·구글 로그인을 시스템 로그인 창에서 하고(구글이 웹뷰 로그인을 막는다),
 * 그 창이 받은 한 번 쓰는 코드로 웹뷰를 여기로 보낸다(korleaguer-app#77). 코드를 api에서 로그인 세션 쿠키로 바꿔 이 브라우저에
 * 넣고, 로그인 버튼을 누른 화면(next)으로 보낸다. 로그인 시작 주소(app/auth/login)가 남긴 '방금 로그인하러 감' 표시는 웹뷰에
 * 그대로 있어서, 돌아간 화면에서 LoginFinisher가 내 선수를 합치고 알림을 띄운다.
 * 코드와 함께 앱이 가진 verifier를 api에 넘긴다(코드만 가로챈 다른 앱은 로그인하지 못한다).
 * 앱 웹뷰가 우리 화면에서 연 요청만 코드를 바꾼다(아래 fromAppScreen). 아니면 코드를 쓰지 않고 실패로 끝낸다.
 * 실패하면 next?login=failed로 보내 LoginFinisher가 실패 알림을 띄운다.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const next = sitePath(params.get("next"));
  const code = params.get("code");
  const verifier = params.get("verifier");
  const cookies =
    fromAppScreen(request) && code !== null && CODE.test(code) && verifier !== null && VERIFIER.test(verifier)
      ? await redeemAppLoginCode(code, verifier)
      : null;

  const response = new NextResponse(null, {
    status: 303,
    headers: {
      location: cookies ? next : withFailure(next),
      // 코드와 verifier가 든 이 주소를 저장하거나 다음 화면의 Referer로 넘기지 않는다
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
  for (const line of cookies ?? []) response.headers.append("set-cookie", line);
  // '방금 로그인함' 표시를 다시 남긴다. 로그인 버튼이 남긴 표시는 10분 뒤 사라져, 로그인 창에 오래 머물면 돌아간 화면이
  // 내 선수를 합치지 않고 앱의 다른 화면에 로그인을 알리지도 않았다(LoginFinisher, #538 리뷰)
  if (cookies) {
    response.cookies.set(LOGIN_MARK_COOKIE, "1", {
      path: "/",
      maxAge: LOGIN_MARK_MAX_AGE,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }
  return response;
}

/** 앱 웹뷰가 주소에 붙이는 이름(korleaguer-app lib/site.ts APP_USER_AGENT: "KORLeaguerApp/0.3.0 (ios; …)") */
const APP_USER_AGENT = /(^|\s)KORLeaguerApp\//;

/**
 * 앱 웹뷰가 우리 화면에서 연 요청인가. 이 주소는 GET 한 번으로 브라우저의 로그인을 바꾸므로, 남이 자기 코드와 verifier를 넣은
 * 링크를 보내 다른 사람을 자기 계정으로 로그인시키지 못하게 한다(korleaguer-web#507).
 * - 앱 웹뷰만 받는다. 일반 브라우저는 앱 로그인을 하지 않는다.
 * - 앱은 로그인을 마치면 지금 보고 있는 우리 화면에서 스크립트로 이 주소를 연다(korleaguer-app WebScreen startLogin).
 *   브라우저가 알려 주는 출발지(Sec-Fetch-Site)가 그때 "same-origin"이다. 다른 사이트의 링크("cross-site")나 바깥에서 바로 연
 *   주소("none", 앱에 넘긴 딥 링크 포함)는 받지 않는다. 이 값을 보내지 않는 옛 웹뷰(iOS 16.3 이하)는 앱 이름만 본다.
 */
function fromAppScreen(request: Request): boolean {
  if (!APP_USER_AGENT.test(request.headers.get("user-agent") ?? "")) return false;
  const from = request.headers.get("sec-fetch-site");
  return from === null || from === "same-origin";
}

/**
 * 우리 사이트 안 경로만 받는다("/players/1?x=1"). 브라우저처럼 주소를 풀어 본 뒤 다른 곳을 가리키면("//다른곳", "/\\다른곳",
 * 사이에 탭·줄바꿈을 넣은 것, 전체 주소) 홈으로 보낸다(열린 이동 막기). 로그인 경로(LOGIN_PATHS)도 홈으로 보낸다.
 * 풀어 본 결과도 한 번 더 풀어 본다: "/.//다른곳"은 풀면 "//다른곳"이 되어, 그대로 돌려주면 브라우저가 다른 사이트로 간다
 */
function sitePath(value: string | null): string {
  if (value === null || !value.startsWith("/")) return "/";
  try {
    const url = new URL(value, SITE);
    if (url.origin !== SITE) return "/";
    // 로그인 경로로 돌아가면 로그인을 다시 시작한다(앱이 로그인 시작 화면을 돌아갈 곳으로 넘긴 때 되풀이됐다, #517)
    if (LOGIN_PATHS.test(url.pathname)) return "/";
    const path = url.pathname + url.search + url.hash;
    return new URL(path, SITE).origin === SITE ? path : "/";
  } catch {
    return "/";
  }
}

/** 로그인을 시작·마무리하는 경로(웹 /auth/…, api /oauth2/authorization/…·/login/oauth2/code/…). 돌아갈 곳으로 받지 않는다 */
const LOGIN_PATHS = /^\/(auth|oauth2|login\/oauth2)(\/|$)/;

/** 경로를 풀어 보는 데만 쓰는 가짜 사이트 주소 */
const SITE = "http://site.invalid";

/** 실패 표시(login=failed)를 붙인 경로. LoginFinisher가 알림을 띄우고 주소에서 지운다 */
function withFailure(path: string): string {
  const url = new URL(path, SITE);
  url.searchParams.set("login", "failed");
  return url.pathname + url.search + url.hash;
}
