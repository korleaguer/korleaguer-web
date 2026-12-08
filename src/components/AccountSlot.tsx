"use client";

// 머리글 오른쪽 사람 원(AccountButton)의 자리. 앱(웹뷰) 안에서는 앱이 시스템 로그인 창을 열 수 있을 때("login" 기능)만 보인다.
// 구글은 웹뷰 안 로그인을 막아서, 그 기능이 없는 옛 앱에서 로그인 창을 열면 구글 로그인이 실패한다.
// 서버는 앱 정보를 모르니 지금 앱(기능 있음)으로 그리고, 옛 앱에서만 화면을 이어받은 뒤 숨긴다(useAppFeature).
import type { ReactNode } from "react";
import { useAppFeature } from "@/lib/app";

export default function AccountSlot({ children }: { children: ReactNode }) {
  const appLogin = useAppFeature("login");
  // PC에서는 소개 글 뒤, 휴대폰에서는 메뉴 뒤 오른쪽 끝(ml-auto는 소개 글이 숨는 휴대폰에서만)
  return <div className={`ml-auto flex shrink-0 md:ml-0 ${appLogin ? "" : "in-app:hidden"}`}>{children}</div>;
}
