"use client"; // 누른 칸에 '받는 중' 점(useLinkStatus)을 보여야 해서 클라이언트 컴포넌트다.

import Link, { useLinkStatus } from "next/link";
import type { ReactNode } from "react";
import { haptic } from "@/lib/app";
import LoadingDots from "@/components/LoadingDots";

/**
 * 선수 고르기 알약 한 칸(사진 + 이름). 뉴스 탭 선수 고르기(news/NewsPlayerPicker)와 선수 페이지 맨 위 선수 알약 줄
 * (player/PlayerPickerNav)이 같이 쓴다. 고른 칸은 연파랑(위 메뉴의 현재 칸과 같은 색).
 * column이면 PC(lg)에서 왼쪽 칸 세로 목록 모양(뉴스 탭), 아니면 PC에서도 가로 알약 그대로다
 */
export default function PickerChip({
  href,
  current,
  replace,
  column = true,
  children,
}: {
  href: string;
  current: boolean;
  /** 기록을 쌓지 않고 바꿔치기(앱 안) */
  replace: boolean;
  /** PC(lg)에서 세로 목록 모양 */
  column?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      replace={replace}
      aria-current={current ? "page" : undefined}
      onClick={() => {
        if (!current) haptic("select");
      }}
      className={`press tap-target flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full py-1.5 pl-1.5 pr-3 text-button ${
        column ? "lg:w-full lg:rounded-xl lg:px-3 lg:py-2" : ""
      } ${
        current
          ? "bg-accent-soft text-accent-ink"
          : `bg-surface text-foreground shadow-[0_0_0_1px_var(--line)] hover:bg-surface-2 ${column ? "lg:bg-transparent lg:shadow-none" : ""}`
      }`}
    >
      <Pending>{children}</Pending>
    </Link>
  );
}

/** 이 칸의 화면을 받는 동안 점 3개(Link 안에서만 쓸 수 있다) */
function Pending({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return (
    <>
      <LoadingDots loading={pending}>
        <span className="flex items-center gap-1.5">{children}</span>
      </LoadingDots>
      {pending && <span className="sr-only"> 불러오는 중</span>}
    </>
  );
}
