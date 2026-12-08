// 관리자 '수집·데이터' 화면(/admin/ingest)이 부르는 api(korleaguer-server#529). 관리자 주소라 웹 서버만 부르고 세션 쿠키를 넘긴다
// (lib/account.ts). 관리자만 보는 값이라 캐시하지 않는다. 서버 컴포넌트와 서버 함수에서만 쓴다.
import { callWithSession } from "./account";
import type { components } from "./api-schema";

type Schemas = components["schemas"];
export type IngestRuns = Schemas["AdminIngestRuns"];
export type IngestRunRow = Schemas["AdminIngestRun"];
export type AdminPhoto = Schemas["AdminIngestPhoto"];
export type MlbAskRow = Schemas["AdminIngestMlbAsk"];
export type ServerInfo = Schemas["AdminIngestServer"];

/** 읽은 결과. denied: 로그인하지 않았거나(401) 관리자가 아니다(403). error: api에 닿지 못했거나 api가 실패했다 */
export type AdminRead<T> = { state: "ok"; value: T } | { state: "denied" } | { state: "error" };

async function read<T>(path: string): Promise<AdminRead<T>> {
  const res = await callWithSession(path);
  if (res === null || (res !== "unreachable" && (res.status === 401 || res.status === 403))) return { state: "denied" };
  if (res === "unreachable" || !res.ok) return { state: "error" };
  try {
    return { state: "ok", value: (await res.json()) as T };
  } catch (e) {
    console.warn(`[admin] ${path} 응답 형식 오류:`, e instanceof Error ? e.message : e);
    return { state: "error" };
  }
}

/** 최근 수집 기록 50개(늦은 순)와 지금 도는 수집이 있는지 */
export const readIngestRuns = () => read<IngestRuns>("/api/admin/ingest/runs");
/** 받을 사진마다 저장 상태(손볼 것 먼저) */
export const readAdminPhotos = () => read<Schemas["AdminIngestPhotos"]>("/api/admin/ingest/photos");
/** MLB에 이미 물었다는 표시(지우면 다음 수집이 다시 묻는다) */
export const readMlbAsks = () => read<Schemas["AdminIngestMlbAsks"]>("/api/admin/ingest/mlb-asks");
/** 서버 커밋·시작 시각·데이터 모드·주기 작업 */
export const readServerInfo = () => read<ServerInfo>("/api/admin/ingest/server");

/** 수집 실행 종류 → 주소 */
export type StartKind = "players" | "season" | "games" | "catch-up";

/**
 * 수집 실행을 건다. api는 잠금만 보고 바로 답하고(202) 수집은 뒤에서 돈다.
 * - started: 걸었다 · running: 이미 도는 수집이 있다(409) · invalid: 시즌·날짜가 틀렸다(400) · failed: 그 밖
 */
export async function startIngest(kind: StartKind, param?: string): Promise<"started" | "running" | "invalid" | "failed"> {
  const query = kind === "season" && param ? `?season=${encodeURIComponent(param)}` : kind === "games" && param ? `?date=${encodeURIComponent(param)}` : "";
  const res = await callWithSession(`/api/admin/ingest/runs/${kind}${query}`, { method: "POST" });
  if (res === null || res === "unreachable") return "failed";
  if (res.status === 202) return "started";
  if (res.status === 409) return "running";
  if (res.status === 400) return "invalid";
  return "failed";
}

/** 사진 한 장 다시 받기 결과. missing은 받을 목록에 없는 사진(그사이 목록이 바뀜) */
export type RefetchResult = Schemas["AdminIngestPhotoRefetch"]["result"] | "missing" | "error";

/** 사진을 원본에서 조건 없이 다시 받는다. 주기 사진 작업이 도는 중이면 그 뒤를 기다려서 30초까지 기다린다 */
export async function refetchPhoto(key: string): Promise<RefetchResult> {
  const res = await callWithSession(`/api/admin/ingest/photos/${encodeURIComponent(key)}/refetch`, {
    method: "POST",
    signal: AbortSignal.timeout(30_000),
  });
  if (res === null || res === "unreachable") return "error";
  if (res.status === 404) return "missing";
  if (!res.ok) return "error";
  try {
    return ((await res.json()) as Schemas["AdminIngestPhotoRefetch"]).result;
  } catch {
    return "error";
  }
}

/** 화면 응답 캐시를 모두 비운다. 비웠으면 true */
export async function clearResponseCaches(): Promise<boolean> {
  const res = await callWithSession("/api/admin/ingest/caches/clear", { method: "POST" });
  return res !== null && res !== "unreachable" && res.ok;
}

/** MLB 물음 표시 하나를 지운다. 지웠거나 이미 없으면 true */
export async function deleteMlbAsk(id: number): Promise<boolean> {
  const res = await callWithSession(`/api/admin/ingest/mlb-asks/${id}`, { method: "DELETE" });
  return res !== null && res !== "unreachable" && (res.ok || res.status === 404);
}
