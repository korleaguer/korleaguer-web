"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PlayerPickerSkeleton, PlayerSkeleton } from "@/components/PageSkeleton";

/**
 * 선수 탭(/players)이 고른 첫 선수 페이지로 화면 안에서 옮겨 간다(기록은 쌓지 않고 바꿔치기). 옮겨 가는 동안 선수 페이지 뼈대를 둔다.
 * 서버 redirect()를 쓰지 않는 까닭: Cache Components에서는 응답 머리(200)가 먼저 나가 HTTP 리디렉트가 되지 않고, 화면 안에서
 * 오류 문서를 거쳐 옮겨 가며 React가 <html>을 새로 그린다. 그때 앱(웹뷰)이 붙여 둔 data-app 표시와 글자 배율이 지워져
 * 앱 안 모양(머리글 등)이 꺼졌다(#618). router.replace는 지금 문서를 그대로 둔다
 */
export default function OpenFirstPlayer({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => router.replace(href), [router, href]);
  return (
    <div className="space-y-3">
      {/* 스크립트를 돌리지 않는 수집기·브라우저는 옮겨 가지 못하니 갈 곳을 링크로 둔다 */}
      <noscript>
        <a href={href}>선수 페이지 열기</a>
      </noscript>
      <PlayerPickerSkeleton />
      <PlayerSkeleton />
    </div>
  );
}
