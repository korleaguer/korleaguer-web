import { NextResponse } from "next/server";
import { LOGIN_MARK_COOKIE, LOGIN_MARK_MAX_AGE } from "@/lib/loginMark";

/** 로그인할 수 있는 공급자. api의 로그인 주소(/oauth2/authorization/{이름})와 이름이 같다 */
const PROVIDERS = new Set(["kakao", "google"]);

/**
 * 로그인 시작. '방금 로그인하러 감' 표시를 남기고 api의 로그인 주소로 보낸다. api 주소는 바깥(Caddy)에서 api로 바로 간다.
 * 공급자에서 돌아오면 api가 홈(/)으로 보내고, 브라우저(LoginFinisher)가 이 표시를 보고 이 브라우저의 내 선수를 계정에 합친다.
 * 표시를 남기지 않고 api 주소로 바로 가면 로그인은 되지만 합치지 않는다
 */
export async function GET(_request: Request, { params }: RouteContext<"/auth/login/[provider]">) {
  const { provider } = await params;
  if (!PROVIDERS.has(provider)) return new NextResponse(null, { status: 404 });

  const response = new NextResponse(null, { status: 303, headers: { location: `/oauth2/authorization/${provider}` } });
  response.cookies.set(LOGIN_MARK_COOKIE, "1", {
    path: "/",
    maxAge: LOGIN_MARK_MAX_AGE,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
