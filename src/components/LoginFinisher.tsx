"use client";

// 공급자에서 로그인하고 돌아온 첫 화면에서 한 번: 이 브라우저에만 있던 내 선수를 계정에 합친다.
// api는 로그인이 끝나면 늘 홈(/)으로 보내서 웹이 그 순간을 따로 받지 못한다. 그래서 로그인 시작 주소(app/auth/login)가 남긴
// '방금 로그인하러 감' 표시를 어느 화면에서든 처음 그릴 때 본다. 표시가 없으면(거의 모든 방문) 아무것도 부르지 않는다.
// 서버 함수가 쿠키를 바꾸면 Next가 지금 화면을 다시 그려 합친 목록이 보인다.
import { useEffect } from "react";
import { mergeMyPlayersAfterLogin } from "@/lib/actions/myPlayers";
import { callAction } from "@/lib/callAction";
import { LOGIN_MARK_COOKIE } from "@/lib/loginMark";

export default function LoginFinisher() {
  useEffect(() => {
    if (!document.cookie.split("; ").some((pair) => pair.startsWith(`${LOGIN_MARK_COOKIE}=`))) return;
    void callAction(mergeMyPlayersAfterLogin);
  }, []);
  return null;
}
