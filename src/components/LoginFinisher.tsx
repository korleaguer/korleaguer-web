"use client";

// 공급자에서 로그인하고 돌아온 첫 화면에서 한 번: 이 브라우저에만 있던 내 선수를 계정에 합치고 '카카오로 로그인했어요'를 띄운다.
// api는 로그인이 끝나면 늘 홈(/)으로 보내서 웹이 그 순간을 따로 받지 못한다. 그래서 로그인 시작 주소(app/auth/login)가 남긴
// '방금 로그인하러 감' 표시를 어느 화면에서든 처음 그릴 때 본다. 표시가 없으면(거의 모든 방문) 아무것도 부르지 않는다.
// 서버 함수가 쿠키를 바꾸면 Next가 지금 화면을 다시 그려 합친 목록과 머리글의 로그인 표시가 보인다.
// 로그인에 실패하면 api가 /?login=failed로 보낸다. 알림을 띄우고 주소에서 그 표시를 지운다(새로고침해도 다시 뜨지 않게).
import { useEffect } from "react";
import { PROVIDER_NAME } from "@/components/ProviderMark";
import { mergeMyPlayersAfterLogin } from "@/lib/actions/myPlayers";
import { noteMyChange } from "@/lib/appRefresh";
import { callAction } from "@/lib/callAction";
import { LOGIN_MARK_COOKIE } from "@/lib/loginMark";
import { toast } from "@/lib/toast";

export default function LoginFinisher() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("login") === "failed") {
      url.searchParams.delete("login");
      window.history.replaceState(window.history.state, "", url);
      toast("로그인하지 못했어요. 다시 해 주세요", { tone: "error" });
    }
    if (!document.cookie.split("; ").some((pair) => pair.startsWith(`${LOGIN_MARK_COOKIE}=`))) return;
    void callAction(mergeMyPlayersAfterLogin).then((result) => {
      // 로그인했으면(합치기가 실패했어도 로그인은 됐을 수 있다) 앱의 다른 화면이 돌아올 때 로그인한 모습으로 다시 그리게 남긴다.
      // 로그인하지 않고 돌아왔으면(null) 바뀐 것이 없다
      if (!result.ok || result.value !== null) noteMyChange();
      // 실패하면 표시가 남아 다음 화면에서 다시 합친다. 그때 알림을 띄운다
      if (!result.ok || result.value === null) return;
      const { provider, added } = result.value;
      const done = provider ? `${PROVIDER_NAME[provider]}로 로그인했어요` : "로그인했어요";
      toast(added > 0 ? `${done}. 이 브라우저에만 있던 ${added}명을 더했어요` : done, { tone: "success" });
    });
  }, []);
  return null;
}
