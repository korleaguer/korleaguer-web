// 관리자 화면(/admin)이 부르는 api. 관리자 주소(/api/admin/**)는 바깥(Caddy)에 열려 있지 않아 웹 서버만 부르고,
// 브라우저가 보낸 세션 쿠키를 넘긴다(lib/account.ts). api가 요청마다 계정의 역할을 DB에서 읽어 관리자가 아니면 403으로 막는다
// (korleaguer-server#526). 관리자만 보는 값이라 캐시하지 않는다. 서버 컴포넌트와 서버 함수에서만 쓴다.
import { callWithSession } from "./account";
import type { components } from "./api-schema";

export type AdminDashboard = components["schemas"]["AdminDashboard"];
/** 수집 한 번(명세가 따로 이름을 두지 않아 대시보드 안 자리에서 꺼낸다) */
export type IngestRun = NonNullable<AdminDashboard["ingest"]["latest"]>;

/**
 * 대시보드를 읽은 결과.
 * - denied: 로그인하지 않았거나(401) 관리자가 아니다(403). 화면은 없는 주소처럼 보인다
 * - error: api에 닿지 못했거나 api가 실패했다
 */
export type DashboardResult = { state: "ok"; dashboard: AdminDashboard } | { state: "denied" } | { state: "error" };

export async function readAdminDashboard(): Promise<DashboardResult> {
  const path = "/api/admin/dashboard";
  const res = await callWithSession(path);
  if (res === null || (res !== "unreachable" && (res.status === 401 || res.status === 403))) return { state: "denied" };
  if (res === "unreachable" || !res.ok) return { state: "error" };
  try {
    return { state: "ok", dashboard: (await res.json()) as AdminDashboard };
  } catch (e) {
    console.warn(`[admin] ${path} 응답 형식 오류:`, e instanceof Error ? e.message : e);
    return { state: "error" };
  }
}

/** 수집 종류(api domain.IngestKind) → 화면 이름 */
export const INGEST_KIND: Record<IngestRun["kind"], string> = {
  PLAYERS: "선수 명단",
  SEASON: "시즌 다시 받기",
  GAMES: "날짜별 경기",
  SCHEDULED: "정기 수집",
  PLAYER_SEASON: "선수 시즌(옛 방식)",
};

/** 수집 결과(api domain.IngestStatus) → 화면 이름 */
export const INGEST_STATUS: Record<IngestRun["status"], string> = {
  RUNNING: "도는 중",
  SUCCESS: "성공",
  BLOCKED: "MLB가 막음",
  FAILED: "실패",
};
