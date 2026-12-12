"use client"; // 마지막 방문 시각은 이 기기 쿠키에 브라우저가 쓴다(화면이 보인 뒤).

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { nextVisit, parseVisit, serializeVisit, VISIT_COOKIE, VISIT_MAX_AGE } from "@/lib/visit";

function mark(): void {
  const raw = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${VISIT_COOKIE}=`))
    ?.slice(VISIT_COOKIE.length + 1);
  const next = serializeVisit(nextVisit(parseVisit(raw), Math.floor(Date.now() / 1000)));
  if (next === raw) return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${VISIT_COOKIE}=${next}; Path=/; Max-Age=${VISIT_MAX_AGE}; SameSite=Lax${secure}`;
}

/**
 * 화면을 열 때마다(주소가 바뀔 때, 숨었던 탭이 다시 보일 때) 마지막 방문 시각을 남긴다(lib/visit.ts). 그리는 것은 없다.
 * 서버가 이 화면을 그릴 때 읽은 값과 같은 규칙으로 고쳐서, 이 화면의 '새 기사 n건'은 그대로이고 다음 화면도 같은 기준으로 센다
 */
export default function VisitMarker() {
  const pathname = usePathname();
  useEffect(mark, [pathname]);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") mark();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  return null;
}
