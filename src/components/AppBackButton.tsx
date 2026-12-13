"use client";

// 앱(웹뷰) 안에서만 보이는 '뒤로' 버튼. 앱에는 브라우저의 뒤로 버튼이 없어서, 탭 첫 화면이 아닌 화면(선수 페이지 등)에 둔다.
// 일반 브라우저에서는 in-app 변형이 꺼져 있어 보이지 않는다(globals.css의 @custom-variant in-app).
import { usePathname, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { appHas, postToApp, useAppFeature } from "@/lib/app";

/**
 * 앱 아래 탭의 첫 화면. 여기서는 뒤로 버튼을 두지 않는다. 앱(korleaguer-app src/app)의 탭과 같다.
 * 기록(/records)·내 선수(/my)·뉴스(/news)·영상(/videos)은 앱에 따라 다르다(아래).
 */
const TAB_ROOTS = new Set(["/", "/players"]);

/**
 * 이 웹뷰가 앱 선수 탭 첫 화면인가. 선수 탭은 /players로 열려 첫 선수 페이지(/players/{id})로 화면 안에서 옮겨 가고, 선수 알약 줄로
 * 이 화면 안에서 선수를 바꾼다(사용자 12-13 C안). 그래서 /players로 연 웹뷰의 선수 페이지는 탭 첫 화면이라 뒤로 버튼이 없다.
 * 앱은 다른 경로 링크를 새 화면(새 웹뷰)으로 쌓아서, 쌓인 선수 페이지는 자기 경로로 열린다.
 * 당겨서 새로고침은 지금 주소(/players/{id})를 다시 받으므로 이 웹뷰의 sessionStorage에 남겨 둔다(웹뷰마다 따로다)
 */
const PLAYERS_TAB_KEY = "kl-players-tab";
const playersTabRoot =
  typeof window !== "undefined" &&
  (() => {
    try {
      if (window.location.pathname === "/players") window.sessionStorage.setItem(PLAYERS_TAB_KEY, "1");
      return window.sessionStorage.getItem(PLAYERS_TAB_KEY) === "1";
    } catch {
      // 저장소를 못 쓰면(막힌 웹뷰) 처음 연 경로로만 본다
      return window.location.pathname === "/players";
    }
  })();

function subscribeNothing() {
  return () => {};
}

/** 돌아갈 기록이 없을 때 갈 곳: 선수 페이지는 선수 목록, 기사 한 건은 뉴스, 선수 이적 소식은 전체 이적 소식, 나머지는 홈 */
function parentOf(pathname: string): string {
  if (pathname.startsWith("/players/")) return "/players";
  if (pathname.startsWith("/news/")) return "/news";
  if (pathname.startsWith("/moves/")) return "/moves";
  return "/";
}

/**
 * 하위 화면을 네이티브로 쌓는 앱(features에 "stack")이면 앱에 이 화면을 닫아 달라고 하고 true.
 * 그 앱에서 선수 화면은 자기만의 웹뷰라 웹 기록이 없어서, 웹 안에서 돌아가면 목록이 같은 화면에 다시 열린다.
 */
function closeAppScreen(): boolean {
  if (!appHas("stack")) return false;
  postToApp({ type: "back" });
  return true;
}

export default function AppBackButton() {
  const pathname = usePathname();
  const router = useRouter();
  // 뉴스(/news)는 뉴스 탭이 있는 앱에서만 탭 첫 화면이고, 옛 앱에서는 쌓인 하위 화면이다.
  // 기록(/records)은 기록 탭 앱(korleaguer-app#46)에서만 탭 첫 화면이다. 옛 앱(4번째 칸이 '내 선수')과 3칸 앱(three-tabs,
  // korleaguer-app#60)에서는 주소로 열거나 쌓아 여는 하위 화면이라 뒤로 버튼을 둔다.
  // 내 선수(/my)는 반대로 옛 앱('내 선수' 탭)에서만 탭 첫 화면이다. 기록 탭 앱과 3칸 앱에서는 알림 '보기'·홈 입구로 쌓아 여는
  // 하위 화면이라 뒤로 버튼을 둔다(전수조사 P1, 이슈 #262).
  // 서버 그리기는 모든 기능을 있다고 보므로 서버 HTML은 3칸 앱 기준(두 화면 모두 뒤로 버튼 있음)이다. 옛 앱에서는 이어받은 뒤 고쳐 그린다.
  const newsTab = useAppFeature("news-tab");
  const recordsTab = useAppFeature("records-tab");
  const threeTabs = useAppFeature("three-tabs");
  // 영상(/videos)은 영상 탭이 있는 앱(4칸, korleaguer-web#479)에서만 탭 첫 화면이다. 그 전 앱에서는 링크로 쌓아 여는 하위 화면이다
  const videosTab = useAppFeature("videos-tab");
  // 서버 그리기와 이어받기에서는 false(서버는 모른다), 이어받은 뒤 이 웹뷰 값으로 고쳐 그린다
  const inPlayersTab = useSyncExternalStore(subscribeNothing, () => playersTabRoot, () => false);
  if (
    TAB_ROOTS.has(pathname) ||
    (inPlayersTab && pathname.startsWith("/players/")) ||
    (pathname === "/news" && newsTab) ||
    (pathname === "/videos" && videosTab) ||
    (pathname === "/records" && recordsTab && !threeTabs) ||
    (pathname === "/my" && !recordsTab && !threeTabs)
  )
    return null;

  return (
    <button
      type="button"
      aria-label="뒤로"
      // 새 앱은 앱이 화면을 닫는다. 옛 앱(탭마다 웹뷰 하나)은 웹 기록으로 돌아가고,
      // 기록이 없으면(주소로 바로 연 경우) 상위 목록으로 간다.
      onClick={() => {
        if (closeAppScreen()) return;
        if (window.history.length > 1) router.back();
        else router.push(parentOf(pathname));
      }}
      // 누르는 자리는 44px(iOS 최소 크기). 화살표가 머리글 왼쪽 여백 선에 오도록 왼쪽으로 당기고, 로고는 버튼 끝에 붙인다.
      // 글자 배율과 상관없이 44px로 둔다(큰 글씨 2배에서 88px로 커져 가운데 제목이 'KOR Le…'로 잘렸다, 이슈 #264)
      className="press -mr-[12px] -ml-[12px] hidden size-[44px] shrink-0 place-items-center rounded-full text-foreground active:bg-surface-2 in-app:grid"
    >
      <svg
        aria-hidden
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  );
}
