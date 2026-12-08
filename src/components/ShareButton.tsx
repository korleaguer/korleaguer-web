"use client";

// 앱(웹뷰) 안 머리글 오른쪽의 공유 버튼(토스처럼 위쪽 오른쪽 하나). 일반 브라우저에서는 브라우저의 공유를 쓰므로 숨긴다.
// 누르면 지금 화면 주소를 공유한다. 받는 쪽에는 미리보기 그림(opengraph-image)이 카드로 붙는다.
// - 공유를 아는 앱(features에 "share"): 앱이 기기 공유 창을 연다
// - 옛 앱: 기기 공유(navigator.share), 그것도 없으면 주소를 복사하고 알림 띠로 알린다(복사하지 못해도 알린다)
import { usePathname } from "next/navigation";
import { appHas, OPEN_PLAYER_SHARE, postToApp, useAppFeature } from "@/lib/app";
import { toast } from "@/lib/toast";

/** 공유할 것이 없는 화면(사람마다 다른 '내 선수') */
const NOT_SHARED = new Set(["/my"]);

export default function ShareButton() {
  const pathname = usePathname();
  // 로그인하는 앱에서는 사람 원(AccountSlot)이 오른쪽 끝으로 밀어 두니 그 바로 옆에 선다. 둘 다 밀면 빈 자리를 나눠 원이 가운데로 간다
  const besideAccount = useAppFeature("login");
  if (NOT_SHARED.has(pathname)) return null;

  async function share() {
    // 선수 페이지는 머리 카드의 공유 창(한국인 순위 카드)을 연다. 단추가 화면에 하나만 있게 선수 페이지의 단추는 앱에서 숨겨 둔다
    if (/^\/players\/\d+$/.test(pathname)) {
      // 창이 받으면 preventDefault로 알려 온다. 받는 곳이 없으면(선수 화면이 아직 그려지는 중 등) 아래 링크 공유로 물러난다
      if (!window.dispatchEvent(new Event(OPEN_PLAYER_SHARE, { cancelable: true }))) return;
    }
    const url = window.location.href;
    // 제목의 ' · KOR Leaguer'는 공유 카드에 사이트 이름이 따로 붙으므로 뺀다
    const title = document.title.replace(/ · KOR Leaguer$/, "");
    if (appHas("share")) {
      postToApp({ type: "share", url, title });
      return;
    }
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
      } catch {
        // 공유 창을 닫은 것도 오류로 온다. 할 일 없음
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("링크를 복사했어요", { tone: "success" });
    } catch {
      // 복사도 못 하면 그렇다고 알린다. 조용히 끝나면 눌렀는데 아무 일도 없는 것처럼 보였다(11-17 점검)
      toast("링크를 복사하지 못했어요", { tone: "error" });
    }
  }

  return (
    <button
      type="button"
      aria-label="공유"
      onClick={share}
      // 누르는 자리는 44px(iOS 최소 크기). 아이콘이 머리글 오른쪽 여백 선에 오도록 오른쪽으로 당긴다(AppBackButton과 대칭)
      className={`press -mr-[12px] ${besideAccount ? "" : "ml-auto"} hidden size-[44px] shrink-0 place-items-center rounded-full text-foreground active:bg-surface-2 in-app:grid`}
    >
      {/* 그림은 기기마다 익숙한 공유 그림으로(Jakob 법칙, 전수조사): 아이폰은 위 화살표가 나오는 상자 */}
      <svg
        aria-hidden
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="in-android-app:hidden"
      >
        <path d="M12 14V3.5" />
        <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
        <path d="M8.5 10H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1.5" />
      </svg>
      {/* 안드로이드는 Material 'share'처럼 점 셋을 잇는 선(같은 22px·선 굵기 2) */}
      <svg
        aria-hidden
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="hidden in-android-app:block"
      >
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.6 13.5 6.8 4" />
        <path d="m15.4 6.5-6.8 4" />
      </svg>
    </button>
  );
}
