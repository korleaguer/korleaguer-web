// 앱(korleaguer-app, 웹뷰)과 주고받는 도우미. 일반 브라우저에서는 모두 아무 일도 하지 않는다.
// 앱이 문서를 그리기 전에 넣어 두는 값과 받는 메시지는 앱 저장소 src/lib/site.ts(APP_BOOT_SCRIPT, WebMessage)와 같아야 한다.

import { useEffect, useSyncExternalStore, type RefObject } from "react";
import { SHEET_LET_GO } from "@/lib/useSheetDrag";

/** 앱 머리글의 공유 단추(ShareButton)가 선수 페이지에 공유 창(PlayerShare)을 열라고 보내는 신호 */
export const OPEN_PLAYER_SHARE = "korleaguer:open-player-share";

type AppWindow = Window & {
  /** 옛 앱(0.1.x)에는 features가 없다 */
  KORLeaguerApp?: { features?: unknown };
  ReactNativeWebView?: { postMessage(message: string): void };
};

/**
 * 앱이 할 수 있는 일. "stack" = 화면을 네이티브로 쌓는다(0.2.0~), "haptic" = 손끝 진동, "share" = 기기 공유 창,
 * "news-tab" = 아래 탭에 '뉴스'(/news)가 있고 앱이 보낸 "navigate" 이벤트로 그 탭의 주소를 바꾼다(korleaguer-app#40),
 * "records-tab" = 아래 탭 4번째가 '내 선수'(/my) 대신 '기록'(/records)이다(korleaguer-app#46부터 알린다. '내 선수' 화면은 웹 #668에서 뺐다),
 * "three-tabs" = 아래 탭이 홈·선수·뉴스 3칸뿐이라 /records는 쌓아 여는 하위 화면이다(korleaguer-app#60부터 알린다. 이 앱은 "records-tab"을 알리지 않는다),
 * "videos-tab" = 아래 탭에 '영상'(/videos)이 있다(4칸, 사용자 12-08 결정). 이 값이 없는 앱에서 /videos는 쌓아 여는 하위 화면이다,
 * "share-image" = 앱이 {type:"share-image", imageUrl, url, title}을 받아 그림을 내려받고 기기 공유 창에 그림 + 링크를 붙인다(korleaguer-app#64부터, 아이폰만 알린다),
 * "login" = 웹의 로그인 시작 주소를 앱이 가로채 시스템 로그인 창으로 연다(korleaguer-app#77·#79). 이 값이 있어야 머리글 사람 원을 보인다(korleaguer-web#503),
 * "theme" = {type:"toggle-theme"}을 받으면 앱 전체(아래 탭·상태 막대·모든 탭의 웹)를 밝게·어둡게 바꾸고 기기에 저장한다(korleaguer-app#126).
 *   이 값이 있어야 앱 머리글에 바꾸기 단추를 보인다(ThemeButton)
 */
type AppFeature =
  | "stack"
  | "haptic"
  | "share"
  | "news-tab"
  | "records-tab"
  | "three-tabs"
  | "videos-tab"
  | "share-image"
  | "login"
  | "theme";

/** 지금 이 웹을 띄운 앱이 그 기능을 갖고 있나. 브라우저나 옛 앱이면 false */
export function appHas(feature: AppFeature): boolean {
  if (typeof window === "undefined") return false;
  const { KORLeaguerApp, ReactNativeWebView } = window as AppWindow;
  const features = KORLeaguerApp?.features;
  return Boolean(ReactNativeWebView) && Array.isArray(features) && features.includes(feature);
}

/** 앱 기능·앱 안인지는 화면을 보는 동안 바뀌지 않으므로 구독할 것이 없다 */
function subscribeNothing(): () => void {
  return () => {};
}

/**
 * 앱에 이 기능이 있나("news-tab": 뉴스 탭, "three-tabs": 아래 탭 3칸). 서버에는 앱 정보가 없어 지금 앱(둘 다 있음)으로
 * 보고 그리고, 브라우저에서 화면을 이어받은 뒤 실제 값으로 다시 그린다(렌더 중에 window를 바로 읽으면 서버 HTML과 첫 화면이 달라
 * React가 화면을 통째로 다시 그린다). 서버를 '없음'으로 두면 지금 앱에서 하위 화면을 열 때마다 버튼이 뒤늦게 끼어들어 로고가 옆으로
 * 튀었다(리뷰 지적, 이슈 #262). 이제는 옛 빌드에서만 고쳐 그린다
 */
export function useAppFeature(feature: AppFeature): boolean {
  return useSyncExternalStore(subscribeNothing, () => appHas(feature), () => true);
}

/**
 * 앱(웹뷰) 안인가. 앱은 첫 버전부터 문서를 그리기 전에 <html data-app="ios|android">를 붙인다(globals.css의 in-app 변형과 같은 표시).
 * 브라우저에서만 부른다(서버에는 문서가 없어 false). 화면을 그릴 때는 useInApp을 쓴다
 */
export function isInApp(): boolean {
  return typeof document !== "undefined" && document.documentElement.hasAttribute("data-app");
}

/** 아이폰 앱 안인가(<html data-app="ios">, globals.css의 in-ios-app 변형과 같은 표시). 아래 탭 막대가 웹 위에 떠 있다 */
function isIosApp(): boolean {
  return typeof document !== "undefined" && document.documentElement.getAttribute("data-app") === "ios";
}

/**
 * 앱(웹뷰) 안인가(isInApp). 서버에서는 브라우저로 보고 그린다(화면 모양이 아니라 누를 때 동작을 고를 때 쓴다)
 */
export function useInApp(): boolean {
  return useSyncExternalStore(subscribeNothing, isInApp, () => false);
}

/**
 * 아이폰 앱 아래 탭 막대가 웹 화면 아래를 덮는 높이(px, 화면 아래 끝부터 홈 표시줄까지 포함). 아이폰 앱이 아니면 0.
 * 값은 globals.css의 --app-tab-bar 하나다(앱이 실제 높이를 넣고, 넣지 않은 옛 앱은 84px). 그 높이를 준 보이지 않는 빈 칸을
 * 잠깐 넣어 잰다: 변수를 글자로 읽어 풀지 않아도 되고, 같은 변수를 쓰는 다른 속성(html의 scroll-padding-bottom)이 나중에
 * 바뀌어도 따라 틀어지지 않는다(#302 리뷰)
 */
export function iosTabBarHeight(): number {
  if (!isIosApp()) return 0;
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;width:0;height:var(--app-tab-bar)";
  document.body.append(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return height;
}

/** 앱에 메시지를 보낸다. 앱 안이 아니면 아무 일도 하지 않는다 */
export function postToApp(message: { type: string } & Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  (window as AppWindow).ReactNativeWebView?.postMessage(JSON.stringify(message));
}

/** 로그인을 시작·마무리하는 경로. 화면이 아니라서 앱 시작 스크립트도 새 화면으로 쌓지 않는다 */
const LOGIN_PATH = /^\/(auth|oauth2)(\/|$)/i;

/**
 * 같은 사이트의 다른 화면(href)을 앱에 새 화면으로 쌓아 열어 달라고 한다({type:"open", path}). 열었으면 true.
 * 링크(a[href])를 누르면 앱 시작 스크립트가 같은 일을 한다(korleaguer-app src/lib/site.ts appBootScript). 링크가 아닌 곳을 눌러
 * 옮기는 부품(줄 전체를 누르는 표, RowLinks)이 쓴다. router.push로 옮기면 지금 웹뷰 안에서 바뀌어 앱의 '뒤로'가 맞지 않는다.
 * 앱 시작 스크립트와 같은 규칙으로 고른다: 화면을 쌓는 앱("stack")이 아니거나, 다른 사이트이거나, 같은 화면에서 ?·#만 바뀌거나,
 * 로그인 경로면 false를 돌려주고 부르는 쪽이 웹 안에서 옮긴다
 */
export function openAppScreen(href: string): boolean {
  if (!appHas("stack")) return false;
  const url = new URL(href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return false;
  if (LOGIN_PATH.test(url.pathname)) return false;
  postToApp({ type: "open", path: url.pathname + url.search + url.hash });
  return true;
}

/** 지금 열려 있는 웹 안 창(모달) 수. 0에서 1이 될 때 '열림', 0으로 돌아갈 때 '닫힘'을 앱에 알린다 */
let openModals = 0;

/**
 * 이 창(<dialog>, 화면을 덮는 모달: 경기 상세·거론 구단 창)이 모달로 열려 있는 동안 앱에 알린다({type:"modal", open}).
 * 부품이 그려졌는지가 아니라 실제 창에 묶는다(#302 리뷰): 창이 열려 있을 때만 '열림'을 보내고, 창이 닫히거나(close) 지워지면 '닫힘'.
 * 창을 여는 훅(lib/useModalDialog.ts)이 showModal 다음에 부른다. 창마다 따로 부르지 않는다.
 * 앱은 그동안 아이폰 왼쪽 끝 밀어 닫기와 아래 탭 누름을 막는다. 창이 떠 있는데 뒤 화면이 통째로 닫히거나 탭이 넘어가지 않게
 * (Apple HIG Modality, 11-17 전수조사). 창이 겹쳐 열려도 첫 창이 열릴 때와 마지막 창이 닫힐 때 한 번씩만 보낸다.
 * 앱 밖에서는 아무 일도 하지 않고, 이 메시지를 모르는 옛 앱은 버린다(korleaguer-app src/lib/site.ts의 WebMessage).
 * 앱 시작 스크립트도 새 문서마다 dialog[open]으로 한 번 보내고 안드로이드는 열고 닫힘도 지켜보지만, 앱은 받은 값을 그대로 쓰고
 * 둘 다 같은 창 상태를 따라가서 겹쳐 와도 같다
 */
export function useAppModal(dialogRef: RefObject<HTMLDialogElement | null>): void {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog?.open) return;
    openModals += 1;
    if (openModals === 1) postToApp({ type: "modal", open: true });
    let closed = false;
    const release = () => {
      if (closed) return;
      closed = true;
      openModals -= 1;
      if (openModals === 0) postToApp({ type: "modal", open: false });
    };
    // 지워지기 전에 창이 먼저 닫혀도 그때 알린다. 닫았다 다시 연 창(개발 모드 StrictMode)에 늦게 도착한 close는 창이 열려 있어 거른다
    const onClose = () => {
      if (!dialog.open) release();
    };
    dialog.addEventListener("close", onClose);
    // 닫기가 시작돼 모달에서 풀리면(useSheetDrag) 내려가는 움직임을 기다리지 않고 바로 '닫힘'을 알린다(#521)
    dialog.addEventListener(SHEET_LET_GO, release);
    return () => {
      dialog.removeEventListener("close", onClose);
      dialog.removeEventListener(SHEET_LET_GO, release);
      release();
    };
  }, [dialogRef]);
}

/**
 * 손끝 진동 종류(토스 앱인토스 triggerHaptic의 tap·tick·success·error와 같은 쓰임).
 * - tap: 가벼운 톡(빼기)
 * - select: 고르기 틱(칸 옮기기, 날짜·그래프 점 고르기)
 * - success / error: 성공·실패(내 선수 넣기 / 꽉 차서 못 넣음)
 */
type HapticStyle = "tap" | "select" | "success" | "error";

/** 앱에 손끝 진동을 요청한다. 진동을 아는 앱(features에 "haptic")에만 보낸다 */
export function haptic(style: HapticStyle): void {
  if (appHas("haptic")) postToApp({ type: "haptic", style });
}
