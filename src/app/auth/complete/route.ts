import { NextResponse } from "next/server";
import { redeemAppLoginCode } from "@/lib/account";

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
 * 실패하면 next?login=failed로 보내 LoginFinisher가 실패 알림을 띄운다.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const next = sitePath(params.get("next"));
  const code = params.get("code");
  const verifier = params.get("verifier");
  const cookies =
    code !== null && CODE.test(code) && verifier !== null && VERIFIER.test(verifier)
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
  return response;
}

/**
 * 우리 사이트 안 경로만 받는다("/players/1?x=1"). 브라우저처럼 주소를 풀어 본 뒤 다른 곳을 가리키면("//다른곳", "/\\다른곳",
 * 사이에 탭·줄바꿈을 넣은 것, 전체 주소) 홈으로 보낸다(열린 이동 막기)
 */
function sitePath(value: string | null): string {
  if (value === null || !value.startsWith("/")) return "/";
  try {
    const url = new URL(value, SITE);
    return url.origin === SITE ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}

/** 경로를 풀어 보는 데만 쓰는 가짜 사이트 주소 */
const SITE = "http://site.invalid";

/** 실패 표시(login=failed)를 붙인 경로. LoginFinisher가 알림을 띄우고 주소에서 지운다 */
function withFailure(path: string): string {
  const url = new URL(path, SITE);
  url.searchParams.set("login", "failed");
  return url.pathname + url.search + url.hash;
}
