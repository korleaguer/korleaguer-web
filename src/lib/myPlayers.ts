// '내 선수'로 고른 선수 id 목록. 가입 없이 이 브라우저 쿠키(앱이면 앱 안 쿠키)에 "1.5.2"처럼 고른 순서대로 저장한다.
// 같은 기기라도 다른 브라우저·앱과는 나누지 않는다. 로그인했으면 계정에 저장한 목록이 기준이고(lib/account.ts),
// 쿠키도 같은 목록으로 맞춰 둔다(로그아웃해도 그 기기 목록이 남게).
// 서버 컴포넌트와 서버 함수(actions.ts)에서만 쓴다.
import { cache } from "react";
import { cookies } from "next/headers";
import { readAccountPlayers } from "./account";
import { parseId } from "./ids";

export const MY_PLAYERS_COOKIE = "kl_my";
/** api가 한 번에 받는 최대 인원과 같다 */
export const MY_PLAYERS_MAX = 20;
/** 쿠키 수명: 1년 */
export const MY_PLAYERS_MAX_AGE = 60 * 60 * 24 * 365;

/** 쿠키 값 → id 목록. 이상한 값은 버리고, 겹치면 처음 것만, 최대 20명 */
export function parseMyPlayers(value: string | undefined): number[] {
  if (!value) return [];
  const ids = value
    .split(".")
    .map(parseId)
    .filter((id): id is number => id != null);
  return [...new Set(ids)].slice(0, MY_PLAYERS_MAX);
}

export function serializeMyPlayers(ids: readonly number[]): string {
  return ids.join(".");
}

/** 이 브라우저 쿠키에 목록을 쓴다. 서버 함수에서만 부를 수 있다(쿠키를 바꾸면 Next가 지금 화면을 다시 그린다) */
export async function writeCookieMyPlayers(ids: readonly number[]): Promise<void> {
  (await cookies()).set(MY_PLAYERS_COOKIE, serializeMyPlayers(ids), {
    path: "/",
    maxAge: MY_PLAYERS_MAX_AGE,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}

/** 이 브라우저 쿠키에 저장한 목록 */
export async function readCookieMyPlayers(): Promise<number[]> {
  return parseMyPlayers((await cookies()).get(MY_PLAYERS_COOKIE)?.value);
}

/**
 * 화면에 보일 내 선수 id 목록. 로그인했으면 계정 목록(다른 기기에서 바꾼 것까지), 아니면 쿠키 목록이다.
 * 로그인했는데 api가 실패하면 쿠키 목록을 보인다(로그인 중에도 쿠키를 계정과 맞춰 두어 거의 같다).
 * 한 요청 안에서는 한 번만 읽는다(화면 여러 조각이 같이 부른다)
 */
export const readMyPlayers = cache(async (): Promise<number[]> => {
  const account = await readAccountPlayers();
  if (account.state === "in") return account.ids.slice(0, MY_PLAYERS_MAX);
  return readCookieMyPlayers();
});
