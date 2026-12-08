// 관리자 '기사·번역' 화면(/admin/content)이 부르는 api(korleaguer-server#534). 관리자 주소라 lib/admin.ts처럼 세션 쿠키를 넘기고
// 캐시하지 않는다. 읽기는 서버 컴포넌트가, 바꾸기는 서버 함수(lib/actions/adminContent.ts)가 부른다.
import { callWithSession } from "./account";
import type { components } from "./api-schema";
import type { AdminArticle, AdminArticles, AdminTitle, AdminTitles, ArticleFilter, Read, Resummary } from "./adminContentShared";

export * from "./adminContentShared";

/** 요약 다시 만들기는 기사 페이지를 받고 AI를 불러 몇십 초 걸릴 수 있다 */
const RESUMMARIZE_TIMEOUT_MS = 90_000;

async function call<T>(path: string, init?: RequestInit): Promise<Read<T>> {
  const res = await callWithSession(path, init);
  if (res === null || (res !== "unreachable" && (res.status === 401 || res.status === 403))) return { state: "denied" };
  if (res === "unreachable") return { state: "error" };
  if (res.status === 400 || res.status === 404) {
    const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
    return { state: "failed", status: res.status, message: typeof body?.error === "string" ? body.error : "" };
  }
  if (!res.ok) return { state: "error" };
  try {
    return { state: "ok", data: (await res.json()) as T };
  } catch (e) {
    console.warn(`[admin] ${path} 응답 형식 오류:`, e instanceof Error ? e.message : e);
    return { state: "error" };
  }
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: body === undefined ? undefined : { "content-type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export function readArticles(filter: ArticleFilter, before: number | null = null): Promise<Read<AdminArticles>> {
  const params = new URLSearchParams();
  if (filter.subject) params.set("subject", filter.subject);
  if (filter.publisher) params.set("publisher", filter.publisher);
  if (filter.givenUp) params.set("givenUp", "true");
  if (filter.hidden) params.set("hidden", "true");
  if (before !== null) params.set("before", String(before));
  const query = params.toString();
  return call(`/api/admin/content/articles${query ? `?${query}` : ""}`);
}

export const hideArticle = (id: number) => call<AdminArticle>(`/api/admin/content/articles/${id}/hide`, json("POST"));
export const unhideArticle = (id: number) => call<AdminArticle>(`/api/admin/content/articles/${id}/unhide`, json("POST"));
export const resummarizeArticle = (id: number) =>
  call<Resummary>(`/api/admin/content/articles/${id}/resummarize`, {
    ...json("POST"),
    signal: AbortSignal.timeout(RESUMMARIZE_TIMEOUT_MS),
  });
export const deleteDestination = (id: number) => call<AdminArticle>(`/api/admin/content/destinations/${id}`, json("DELETE"));

export const readBlockedHosts = () =>
  call<components["schemas"]["AdminContentBlockedHosts"]>("/api/admin/content/blocked-hosts");
export const blockHost = (host: string, days: number) =>
  call<components["schemas"]["AdminContentBlockedHosts"]>("/api/admin/content/blocked-hosts", json("POST", { host, days }));
export const unblockHost = (host: string) =>
  call<components["schemas"]["AdminContentBlockedHosts"]>(
    `/api/admin/content/blocked-hosts/${encodeURIComponent(host)}`,
    json("DELETE"),
  );

export function readTitles(q: string | null, before: number | null = null): Promise<Read<AdminTitles>> {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (before !== null) params.set("before", String(before));
  const query = params.toString();
  return call(`/api/admin/content/highlight-titles${query ? `?${query}` : ""}`);
}

export const correctTitle = (id: number, titleKo: string) =>
  call<AdminTitle>(`/api/admin/content/highlight-titles/${id}`, json("PUT", { titleKo }));
