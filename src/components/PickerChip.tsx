"use client"; // 누른 칸에 '받는 중' 점(useLinkStatus)을 보여야 해서 클라이언트 컴포넌트다.

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { haptic, useInApp } from "@/lib/app";
import LoadingDots from "@/components/LoadingDots";

/**
 * 선수 고르기 알약 한 칸(사진 + 이름). 뉴스 탭 선수 고르기(news/NewsPlayerPicker)와 선수 페이지 맨 위 선수 알약 줄
 * (player/PlayerPickerNav)이 같이 쓴다. 고른 칸은 연파랑(위 메뉴의 현재 칸과 같은 색).
 * column이면 PC(lg)에서 왼쪽 칸 세로 목록 모양(뉴스 탭), 아니면 PC에서도 가로 알약 그대로다.
 * switchInApp이면 앱 안에서는 링크 대신 버튼으로 그려 이 화면에서 바꿔치기한다. 앱은 경로가 다른 같은 사이트 링크 누름을 가로채
 * 새 화면으로 쌓아서(korleaguer-app lib/site.ts appBootScript), 선수 알약(/players/{id})을 누를 때마다 화면이 한 장씩 쌓였다.
 * 뉴스 알약은 ?player=만 바뀌어 가로채지 않으니 링크 그대로다
 */
export default function PickerChip({
  href,
  current,
  replace,
  column = true,
  switchInApp = false,
  children,
}: {
  href: string;
  current: boolean;
  /** 기록을 쌓지 않고 바꿔치기(앱 안) */
  replace: boolean;
  /** PC(lg)에서 세로 목록 모양 */
  column?: boolean;
  /** 앱 안에서는 버튼으로 그려 이 화면에서 바꿔치기(router.replace) */
  switchInApp?: boolean;
  children: ReactNode;
}) {
  const inApp = useInApp();
  const router = useRouter();
  const [switching, startSwitch] = useTransition();
  const className = `press tap-target flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full py-1.5 pl-1.5 pr-3 text-button ${
    column ? "lg:w-full lg:rounded-xl lg:px-3 lg:py-2" : ""
  } ${
    current
      ? "bg-accent-soft text-accent-ink"
      : `bg-surface text-foreground shadow-[0_0_0_1px_var(--line)] hover:bg-surface-2 ${column ? "lg:bg-transparent lg:shadow-none" : ""}`
  }`;
  if (switchInApp && inApp) {
    return (
      <button
        type="button"
        aria-current={current ? "page" : undefined}
        onClick={() => {
          if (current) return;
          haptic("select");
          startSwitch(() => router.replace(href));
        }}
        className={className}
      >
        <Dots pending={switching}>{children}</Dots>
      </button>
    );
  }
  return (
    <Link
      href={href}
      replace={replace}
      aria-current={current ? "page" : undefined}
      onClick={() => {
        if (!current) haptic("select");
      }}
      className={className}
    >
      <Pending>{children}</Pending>
    </Link>
  );
}

/** 이 칸의 화면을 받는 동안 점 3개(Link 안에서만 쓸 수 있다) */
function Pending({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <Dots pending={pending}>{children}</Dots>;
}

function Dots({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <>
      <LoadingDots loading={pending}>
        <span className="flex items-center gap-1.5">{children}</span>
      </LoadingDots>
      {pending && <span className="sr-only"> 불러오는 중</span>}
    </>
  );
}
