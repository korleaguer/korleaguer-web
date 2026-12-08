"use client"; // 지금 주소로 고른 칸을 정해야 해서 클라이언트 컴포넌트다.

import { usePathname } from "next/navigation";
import PillNav from "@/components/PillNav";

/** '기사·번역' 안의 세 화면(기사, 하이라이트 번역, 막은 사이트) 사이 이동 */
const TABS = [
  { href: "/admin/content", label: "기사" },
  { href: "/admin/content/titles", label: "하이라이트 번역" },
  { href: "/admin/content/hosts", label: "막은 사이트" },
] as const;

export default function ContentTabs() {
  const pathname = usePathname();
  return (
    <PillNav
      label="기사·번역 화면"
      className="-mx-1 mt-3 gap-0.5 overflow-x-auto px-1 pb-1"
      // 칸 높이 44px(누름 영역, UX-DIRECTION §2)
      itemClass="whitespace-nowrap px-3 py-3 text-button"
      idleClass="text-muted hover:bg-surface-2 hover:text-foreground"
      scroll={false}
      items={TABS.map(({ href, label }) => ({ href, label, current: pathname === href ? "page" : undefined }))}
    />
  );
}
