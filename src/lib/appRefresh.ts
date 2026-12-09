// 앱이 '다시 보임'(focus: 다른 탭이나 위에 쌓인 화면에서 돌아옴, 오래 내려 둔 앱을 다시 엶)을 알릴 때 이 화면을 서버에서 다시
// 그릴지 정한다(AppBridge, 이슈 #534). 앱은 화면마다 웹뷰(문서)가 따로라서, 한 화면에서 바꾼 내 선수·로그인이 다른 화면에는
// 저절로 보이지 않는다. 예전에는 돌아올 때마다 다시 그려, 선수 페이지에서 홈으로 돌아오기만 해도 서버 요청 6건(약 35KB)이 나가고
// 화면이 다시 그려졌다. 이제는 둘 중 하나일 때만 다시 그린다.
// - 이 화면을 그린 뒤 다른 화면에서 내 선수나 로그인을 바꿨다: 바꾼 화면이 기기 저장소(localStorage)에 바꾼 때를 남긴다.
//   앱의 웹뷰들은 쿠키와 기기 저장소를 함께 쓴다.
// - 이 화면을 그린 지 STALE_AFTER_MS가 지났다: 그사이 서버가 새 기록을 받아 왔을 수 있다.
// - 이 화면이 AWAY_MS 넘게 숨어 있었다(앱을 내렸다가 다시 엶): 그사이 다른 기기(PC 웹 등)에서 내 선수를 바꿨을 수 있다.
//   다른 기기에서 바꾼 것은 이 기기 저장소에 남지 않아서, 앱을 다시 열 때는 예전처럼 다시 그린다(#538 리뷰).
// 앱을 켜 둔 채 다른 기기에서 바꾸고 탭만 오가면 STALE_AFTER_MS까지 늦게 보일 수 있다.
// 브라우저에서는 '다시 보임'이 오지 않으므로 아무것도 남기지 않는다.
import { isInApp } from "@/lib/app";

/** 기기 저장소 이름: 내 선수나 로그인을 마지막으로 바꾼 때(밀리초) */
const CHANGED_AT_KEY = "kl-changed-at";

/**
 * 그린 지 이만큼 지난 화면은 돌아올 때 다시 그린다: 10분.
 * 서버는 경기 기록을 12분마다, 기사를 30분마다 받아 온다(korleaguer-server application.properties의 ingest·news cron).
 * 그보다 자주 다시 그려도 대부분 같은 화면이라 요청만 는다. 경기 기록 수집 간격(12분)보다 짧게 두어, 돌아온 화면이 수집을 두 번
 * 건너뛴 기록을 보이지 않게 한다
 */
export const STALE_AFTER_MS = 10 * 60 * 1000;

/**
 * 이 문서가 서버에서 화면을 마지막으로 받은 때. 처음 값은 문서를 요청한 때다(서버는 그 뒤에 그렸으므로, 그 전에 바꾼 것은 이미
 * 담겨 있다). 문서를 새로 불러오면(당겨서 새로고침 등) 이 모듈도 새로 읽혀 다시 정해진다
 */
let renderedAt = typeof performance === "undefined" ? 0 : performance.timeOrigin;

/**
 * 앱을 이만큼 넘게 내려 두었다 열면 다시 그린다: 1분. 앱도 1분 넘게 내렸다 열 때만 '다시 보임'을 보낸다
 * (korleaguer-app WebScreen의 REFRESH_AFTER_BACKGROUND_MS). 앱을 내리면 웹뷰 문서가 숨는다(visibilitychange).
 * 탭이나 위에 쌓인 화면에 가려질 때 문서가 숨는지는 기기마다 다를 수 있어, 짧게 가려진 것은 세지 않는다
 */
const AWAY_MS = 60 * 1000;

/** 문서가 숨은 때(숨어 있지 않으면 null)와, 마지막으로 그린 뒤 AWAY_MS 넘게 숨어 있었는지 */
let hiddenAt: number | null = null;
let awayLong = false;
if (typeof document !== "undefined") {
  if (document.visibilityState === "hidden") hiddenAt = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt ??= Date.now();
    } else if (hiddenAt !== null) {
      if (Date.now() - hiddenAt >= AWAY_MS) awayLong = true;
      hiddenAt = null;
    }
  });
}

/** 기기 저장소에 남은 '바꾼 때'. 남은 값이 없으면 0, 저장소를 못 읽으면 null */
function readChangedAt(): number | null {
  try {
    const value = Number(localStorage.getItem(CHANGED_AT_KEY) ?? 0);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return null;
  }
}

/**
 * 내 선수(넣기·빼기·순서)나 로그인 상태(로그인·로그아웃·탈퇴)를 바꿨다고 남긴다. 그 서버 함수가 성공한 뒤 부른다.
 * 이 화면은 서버 함수가 쿠키를 바꾸며 이미 다시 그렸으므로, 이 화면으로 돌아올 때는 다시 그리지 않는다
 */
export function noteMyChange(): void {
  if (!isInApp()) return;
  const now = Date.now();
  renderedAt = now;
  try {
    localStorage.setItem(CHANGED_AT_KEY, String(now));
  } catch {
    // 기기 저장소를 못 쓰면 다른 화면은 돌아올 때마다 다시 그린다(refreshOnFocus)
  }
}

/**
 * 앱이 '다시 보임'을 알렸을 때 서버에서 다시 그려야 하나. 그래야 하면 그린 때를 지금으로 적고 true를 돌려준다.
 * 기기 저장소를 못 읽으면 다른 화면에서 바꾼 것을 알 수 없어 예전처럼 늘 다시 그린다
 */
export function refreshOnFocus(): boolean {
  // 연결이 없으면 다시 그리기가 실패한다. 그린 때를 적지 않고 다음 '다시 보임'에 다시 본다(#538 리뷰)
  if (navigator.onLine === false) return false;
  const now = Date.now();
  const changedAt = readChangedAt();
  // '다시 보임'이 문서가 다시 보이기 전에 올 수도 있어, 아직 숨어 있는 시간도 센다
  const away = awayLong || (hiddenAt !== null && now - hiddenAt >= AWAY_MS);
  const stale = away || changedAt === null || changedAt > renderedAt || now - renderedAt >= STALE_AFTER_MS;
  if (stale) {
    renderedAt = now;
    awayLong = false;
    // 아직 숨어 있으면 지금부터 다시 센다. 곧 문서가 보일 때 이번에 센 시간으로 한 번 더 다시 그리지 않게 한다
    if (hiddenAt !== null) hiddenAt = now;
  }
  return stale;
}
