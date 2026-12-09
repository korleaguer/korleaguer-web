// 카카오·구글 로그인 상태와 계정에 저장한 내 선수. 로그인은 api가 맡고(korleaguer-server member 모듈), 웹 서버는 브라우저가
// 보낸 세션 쿠키(kl_session)를 그대로 api에 넘겨 묻는다. api의 /api/me…는 바깥(Caddy)에 열려 있지 않아 웹 서버만 부를 수 있다.
// 사람마다 다른 응답이라 캐시하지 않는다(lib/api.ts의 '잠깐 재사용'을 쓰지 않는다).
// 서버 컴포넌트와 서버 함수에서만 쓴다.
import { cache } from "react";
import { cookies } from "next/headers";
import { apiUrl } from "./apiUrl";
import type { components } from "./api-schema";

/** api가 로그인한 브라우저에 주는 세션 쿠키(HttpOnly). 웹은 읽어서 api에 넘기기만 한다 */
export const SESSION_COOKIE = "kl_session";

/**
 * 계정의 내 선수를 읽은 결과.
 * - out: 로그인하지 않았다(세션 쿠키가 없거나 api가 401. 세션이 끝났거나 탈퇴한 계정)
 * - in: 로그인했다. ids는 계정에 저장한 내 선수(화면 순서)
 * - error: 로그인했을 수도 있는데 api에 닿지 못했거나 api가 실패했다
 */
export type AccountPlayers = { state: "out" } | { state: "in"; ids: number[] } | { state: "error" };

const TIMEOUT_MS = 5000;

/** 세션 쿠키를 넘겨 api를 부른다. 세션 쿠키가 없으면 부르지 않고 null, 연결이 안 되면 "unreachable". 관리자 화면(lib/admin.ts)도 쓴다 */
export async function callWithSession(path: string, init: RequestInit = {}): Promise<Response | null | "unreachable"> {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!session) return null;
  try {
    return await fetch(apiUrl(path), {
      ...init,
      headers: { ...init.headers, cookie: `${SESSION_COOKIE}=${session}` },
      cache: "no-store",
      // 오래 걸리는 요청(관리자 'AI 요약 다시 만들기', '사진 다시 받기')은 부르는 쪽이 더 긴 signal을 넘긴다
      signal: init.signal ?? AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    console.warn(`[account] ${path} 연결 실패:`, e instanceof Error ? e.message : e);
    return "unreachable";
  }
}

/** 응답 → 계정 내 선수 결과 */
async function toAccountPlayers(res: Response | null | "unreachable", path: string): Promise<AccountPlayers> {
  if (res === null || (res !== "unreachable" && res.status === 401)) return { state: "out" };
  if (res === "unreachable" || !res.ok) return { state: "error" };
  try {
    const body = (await res.json()) as components["schemas"]["MyPlayersBody"];
    return { state: "in", ids: body.playerIds };
  } catch (e) {
    console.warn(`[account] ${path} 응답 형식 오류:`, e instanceof Error ? e.message : e);
    return { state: "error" };
  }
}

/** 계정에 저장한 내 선수를 읽는다. 한 요청 안에서는 한 번만 묻는다(화면 여러 조각이 같이 부른다) */
export const readAccountPlayers = cache(async (): Promise<AccountPlayers> => {
  return toAccountPlayers(await callWithSession("/api/me/players"), "/api/me/players");
});

/** 계정의 내 선수를 이 목록으로 통째로 바꾼다. api가 저장한 목록(없는 선수는 빠진다)을 돌려준다 */
export async function saveAccountPlayers(ids: readonly number[]): Promise<AccountPlayers> {
  const path = "/api/me/players";
  const res = await callWithSession(path, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ playerIds: ids }),
  });
  return toAccountPlayers(res, path);
}

/** 로그인한 공급자(api의 Account.Provider 이름) */
export type Provider = components["schemas"]["MeResponse"]["provider"];

/**
 * 지금 로그인 상태. error는 로그인했을 수도 있는데 api에 닿지 못했거나 api가 실패한 것.
 * admin은 관리자 계정인지(korleaguer-server#526). 관리자 화면(/admin)을 보일지 정한다. api가 관리자 주소를 따로 다시 막는다
 */
export type Account = { state: "out" } | { state: "in"; provider: Provider; admin: boolean } | { state: "error" };

/** 로그인 상태를 묻는다. 한 요청 안에서는 한 번만 묻는다(머리글과 화면이 같이 부른다) */
export const readAccount = cache(async (): Promise<Account> => {
  const path = "/api/me";
  const res = await callWithSession(path);
  if (res === null || (res !== "unreachable" && res.status === 401)) return { state: "out" };
  if (res === "unreachable" || !res.ok) return { state: "error" };
  try {
    const body = (await res.json()) as components["schemas"]["MeResponse"];
    return { state: "in", provider: body.provider, admin: body.admin };
  } catch (e) {
    console.warn(`[account] ${path} 응답 형식 오류:`, e instanceof Error ? e.message : e);
    return { state: "error" };
  }
});

/** 이 브라우저의 로그인 세션을 끝낸다. api가 실패해도 이 브라우저에서는 세션 쿠키를 지운다(부르는 쪽) */
export async function endSession(): Promise<void> {
  await callWithSession("/api/me/logout", { method: "POST" });
}

/**
 * 탈퇴: 계정과 계정에 저장한 내 선수를 지우고 모든 기기의 로그인을 끝낸다(카카오는 연결도 끊는다).
 * 지웠거나 이미 로그인이 끝났으면 true, api에 닿지 못했거나 실패하면 false
 */
export async function deleteAccount(): Promise<boolean> {
  const res = await callWithSession("/api/me", { method: "DELETE" });
  if (res === null) return true;
  if (res === "unreachable") return false;
  return res.ok || res.status === 401;
}

/**
 * 앱 로그인 코드(시스템 로그인 창에서 받은 한 번 쓰는 60초 코드)를 이 브라우저의 로그인 세션으로 바꾼다(korleaguer-server#525).
 * 맞으면 api가 준 세션 쿠키(Set-Cookie 줄)를 돌려주고, 코드가 틀렸거나 만료·이미 썼거나 api에 닿지 못하면 null.
 * 이 브라우저에 이미 세션이 있으면 함께 넘겨 api가 지우게 한다(다른 계정으로 로그인해 있었으면 그 세션을 끝낸다)
 */
export async function redeemAppLoginCode(code: string, verifier: string): Promise<string[] | null> {
  const path = "/api/login/app-code";
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    const res = await fetch(apiUrl(path), {
      method: "POST",
      headers: { "content-type": "application/json", ...(session ? { cookie: `${SESSION_COOKIE}=${session}` } : {}) },
      body: JSON.stringify({ code, verifier }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status !== 204) {
      if (res.status !== 400) console.warn(`[account] ${path} 실패: ${res.status}`);
      return null;
    }
    const sessionCookies = res.headers.getSetCookie().filter((line) => line.startsWith(`${SESSION_COOKIE}=`));
    return sessionCookies.length > 0 ? sessionCookies : null;
  } catch (e) {
    console.warn(`[account] ${path} 연결 실패:`, e instanceof Error ? e.message : e);
    return null;
  }
}
