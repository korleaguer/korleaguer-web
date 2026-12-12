// 마지막 방문 시각: 홈 성적표·내 선수 카드의 '새 기사 n건'을 세는 기준(이슈 #566). 가입 없이 이 기기 쿠키에 둔다.
// 값 모양: "기준:마지막"(유닉스 초). 기준은 이번 방문 전에 마지막으로 머문 때이고, 마지막은 이번 방문에서 가장 늦게 연 때다.
// 30분 넘게 쉬었다 오면 새 방문이라 기준이 지난 방문의 마지막으로 옮겨 간다. 한 방문 안에서는 기준이 그대로라 화면을 옮겨 다녀도
// 숫자가 줄지 않는다. 화면을 그릴 때는 읽기만 하고(visitSince), 브라우저가 화면을 열 때마다 부르는 /visit(app/visit/route.ts)이
// 같은 규칙(nextVisit)으로 쓴다. 둘 다 서버 시계라 기기 시계가 틀려도 기준이 어긋나지 않는다.
// 쿠키가 아예 없으면 처음 온 기기라 '새 기사'를 보이지 않는다(뉴스 탭 '새' 표시와 같은 규칙, lib/newsSeen.ts).

export const VISIT_COOKIE = "kl_visit";
/** 쿠키 수명: 1년(뉴스 본 때와 같다) */
export const VISIT_MAX_AGE = 60 * 60 * 24 * 365;
/** 이만큼 넘게 쉬면 새 방문: 30분(웹 분석 도구의 흔한 세션 기준) */
const VISIT_GAP_SECONDS = 30 * 60;
/** 한 방문의 기준은 이보다 오래 머물지 않는다: 하루. 30분 안쪽으로 계속 드나들면 새 방문이 시작되지 않아 기준이 며칠 전에 남았다 */
const VISIT_MAX_SECONDS = 24 * 60 * 60;

export interface Visit {
  /** 이번 방문의 기준(유닉스 초). 이 뒤에 나온 기사가 새 기사다 */
  base: number;
  /** 이번 방문에서 마지막으로 화면을 연 때(유닉스 초) */
  last: number;
}

/** 쿠키 값 → 방문. 없거나 모양이 틀리면 null(처음 온 기기로 본다) */
export function parseVisit(value: string | undefined): Visit | null {
  const m = value ? /^(\d{1,12}):(\d{1,12})$/.exec(value) : null;
  if (!m) return null;
  const base = Number(m[1]);
  const last = Number(m[2]);
  return base > 0 && base <= last ? { base, last } : null;
}

export function serializeVisit(visit: Visit): string {
  return `${visit.base}:${visit.last}`;
}

/**
 * 지금(초) 화면을 열었을 때의 방문. 처음 온 기기는 지금부터, 30분 넘게 쉬었으면 지난 마지막이 새 기준이다.
 * 기준이 하루보다 오래됐으면 지난 마지막으로 옮긴다(계속 드나드는 사람도 하루에 한 번은 기준이 앞으로 온다)
 */
export function nextVisit(prev: Visit | null, now: number): Visit {
  if (prev === null) return { base: now, last: now };
  if (now - prev.last > VISIT_GAP_SECONDS || now - prev.base > VISIT_MAX_SECONDS) return { base: prev.last, last: now };
  return { base: prev.base, last: Math.max(prev.last, now) };
}

/** 새 기사를 세는 기준 시각(ISO). 처음 온 기기면 null(세지 않는다). /visit이 쿠키를 고치기 전에 그려도 같은 값이 나온다 */
export function visitSince(cookieValue: string | undefined, now: number): string | null {
  const prev = parseVisit(cookieValue);
  // 초 단위라 밀리초 '.000'은 떼고 보낸다(2026-12-10T15:00:00Z)
  return prev === null ? null : new Date(nextVisit(prev, now).base * 1000).toISOString().replace(".000Z", "Z");
}
