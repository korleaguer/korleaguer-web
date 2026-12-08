"use client"; // 지금 주소로 고른 칸을 정해야 해서 클라이언트 컴포넌트다.

import { usePathname } from "next/navigation";
import PillNav from "@/components/PillNav";

/**
 * 관리자 화면 사이 이동. 휴대폰은 위 가로 알약, PC(1024px 이상)는 왼쪽 세로 목록. 관리자 화면을 더할 때는 이 목록에 한 줄을 더하고
 * app/admin 아래에 페이지를 만든다(기사·수집·회원 화면은 자리만 있고 내용은 뒤 작업이 채운다).
 */
const LINKS = [
  { href: "/admin", label: "대시보드" },
  { href: "/admin/content", label: "기사·번역" },
  { href: "/admin/ingest", label: "수집·데이터" },
  { href: "/admin/members", label: "회원" },
] as const;

export default function AdminNav() {
  const pathname = usePathname();
  return (
    <PillNav
      label="관리자 메뉴"
      className="-mx-1 gap-0.5 overflow-x-auto px-1 pb-1 lg:sticky lg:top-4 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0"
      // 칸 높이 44px(누름 영역, UX-DIRECTION §2)
      itemClass="whitespace-nowrap px-3 py-3 text-button"
      idleClass="text-muted hover:bg-surface-2 hover:text-foreground"
      items={LINKS.map(({ href, label }) => ({ href, label, current: currentOf(href, pathname) }))}
    />
  );
}

function currentOf(href: string, pathname: string): "page" | "true" | undefined {
  if (pathname === href) return "page";
  if (href !== "/admin" && pathname.startsWith(`${href}/`)) return "true";
  return undefined;
}
