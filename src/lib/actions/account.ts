"use server";

import { cookies } from "next/headers";
import { deleteAccount, endSession, SESSION_COOKIE } from "@/lib/account";

/**
 * 로그아웃. 이 브라우저의 내 선수 쿠키는 로그인 중에도 계정과 맞춰 두어서 그대로 남는다.
 * api가 실패해도 이 브라우저의 세션 쿠키는 지운다(세션은 api에서 90일 뒤 저절로 끝난다)
 */
export async function logout(): Promise<void> {
  await endSession();
  (await cookies()).delete(SESSION_COOKIE);
}

/** 탈퇴. 실패하면 던진다(화면에 '탈퇴하지 못했어요'). 이 브라우저의 내 선수 쿠키는 남는다 */
export async function withdraw(): Promise<void> {
  if (!(await deleteAccount())) throw new Error("탈퇴하지 못했어요");
  (await cookies()).delete(SESSION_COOKIE);
}
