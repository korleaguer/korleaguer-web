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

/** 세션 쿠키를 넘겨 api를 부른다. 세션 쿠키가 없으면 부르지 않고 null, 연결이 안 되면 "unreachable" */
async function callWithSession(path: string, init: RequestInit = {}): Promise<Response | null | "unreachable"> {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!session) return null;
  try {
    return await fetch(apiUrl(path), {
      ...init,
      headers: { ...init.headers, cookie: `${SESSION_COOKIE}=${session}` },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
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
