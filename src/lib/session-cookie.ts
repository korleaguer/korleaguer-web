// 로그인 세션 쿠키(kl_session)를 api에 넘길 때 쓰는 모양 검사. proxy.ts(next/headers를 못 쓴다)와 lib/account.ts가 함께 쓴다.

/** api가 로그인한 브라우저에 주는 세션 쿠키(HttpOnly). 웹은 읽어서 api에 넘기기만 한다 */
export const SESSION_COOKIE = "kl_session";

/**
 * api(Spring Session)가 주는 값은 세션 id(UUID)를 Base64로 쓴 48글자다. 넘기기 전에 이 글자들만 받는다(korleaguer-web#511).
 * 검사하지 않으면 `%3B`처럼 쓴 값이 풀려 ';'가 되고, api에 보내는 쿠키 머리글에 다른 쿠키를 끼워 넣을 수 있다.
 */
const SESSION_VALUE = /^[A-Za-z0-9+/=]{1,128}$/;

/** api에 넘길 cookie 머리글 값. 쿠키가 없거나 세션 모양이 아니면 null(로그인하지 않은 것으로 본다) */
export function sessionCookieHeader(value: string | undefined): string | null {
  if (!value || !SESSION_VALUE.test(value)) return null;
  return `${SESSION_COOKIE}=${value}`;
}
