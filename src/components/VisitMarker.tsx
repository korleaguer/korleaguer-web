"use client"; // 화면이 보인 뒤 마지막 방문 시각을 남기려고 /visit을 부른다.

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** 이보다 자주는 부르지 않는다: 1분. 방문 규칙은 30분 단위라 마지막 시각이 1분 늦어도 같다 */
const MIN_INTERVAL_MS = 60 * 1000;
/** 마지막으로 부른 때(이 탭의 시계, 간격만 잰다) */
let lastSent = -Infinity;

function mark(): void {
  const now = performance.now();
  if (now - lastSent < MIN_INTERVAL_MS) return;
  lastSent = now;
  // 실패해도 다음 화면에서 다시 부른다. 쿠키는 서버가 서버 시계로 쓴다(app/visit/route.ts)
  fetch("/visit", { method: "POST", keepalive: true }).catch(() => {});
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
