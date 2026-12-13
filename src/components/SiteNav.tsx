"use client"; // 지금 주소(usePathname)를 읽어서 현재 메뉴를 표시해야 해서 클라이언트 컴포넌트다.

import { usePathname } from "next/navigation";
import { preconnectVideoHosts } from "@/lib/videoHosts";
import PillNav from "./PillNav";

const LINKS = [
  { href: "/", label: "홈" },
  { href: "/players", label: "선수" },
  { href: "/news", label: "뉴스" },
  // 누르기 시작하면 MLB 영상 서버 연결을 미리 연다(이슈 #551). 화면을 받는 동안 연결이 끝나 첫 영상이 빨리 온다
  { href: "/videos", label: "영상", onPressStart: preconnectVideoHosts },
];

/**
 * "page": 지금 이 페이지, "true": 이 메뉴 아래 화면(예: /players/1 은 "선수", 기사 한 건 /news/1 은 "뉴스" 아래), 그 외 undefined.
 */
function currentOf(href: string, pathname: string | null) {
  if (pathname == null) return undefined;
  if (pathname === href) return "page";
  if (href === "/") return undefined;
  return pathname.startsWith(`${href}/`) ? "true" : undefined;
}

/** 상단 메뉴. pathname이 null이면 현재 메뉴 표시 없이 그린다(주소를 알기 전 자리 표시). 현재 메뉴는 연파랑 알약이 미끄러져 표시한다. */
export function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    // 앱 안에서는 숨긴다. 앱 아래 탭(홈·선수·뉴스·영상)이 같은 일을 한다.
    // 칸보다 넓으면(큰 글씨 2배의 휴대폰: 메뉴와 사람 원이 529px까지 나가 화면 밖으로 밀렸다, 이슈 #608) 메뉴 줄만 옆으로 밀어 본다.
    // 네이버·다음 모바일 웹의 윗 메뉴 줄과 같다. 로고와 사람 원은 줄지 않아 늘 화면 안에 있다. 보통 글씨에서는 다 들어가 밀리지 않는다.
    // 더 볼 칸이 오른쪽에 남았으면(data-more) 끝 2rem을 흐리게 해 밀어 볼 수 있다는 것을 보인다(칩 줄의 흔한 모양).
    // 둘레 6px 여백(p-1.5, 바깥은 -m-1.5로 되돌림)은 칸의 44px 누름 영역(tap-target, 위아래)과 키보드 포커스 테두리(바깥 4px, 맨 앞·끝 칸 양옆)가
    // 밀어 보는 칸에 잘리지 않게 둔다
    <PillNav
      label="주요 메뉴"
      className="-mx-1.5 -my-1.5 min-w-0 gap-0.5 overflow-x-auto px-1.5 py-1.5 [scrollbar-width:none] in-app:hidden data-more:[mask-image:linear-gradient(to_right,black_calc(100%_-_2rem),transparent)] sm:gap-1 [&::-webkit-scrollbar]:hidden"
      itemClass="whitespace-nowrap px-2.5 py-1.5 text-button sm:px-3"
      idleClass="text-muted hover:bg-surface-2 hover:text-foreground"
      items={LINKS.map((link) => ({ ...link, current: currentOf(link.href, pathname) }))}
    />
  );
}

export default function SiteNav() {
  return <NavLinks pathname={usePathname()} />;
}
