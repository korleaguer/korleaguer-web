// 관리자 회원 관리(/admin/members)가 부르는 api(korleaguer-server#528). lib/admin.ts처럼 세션 쿠키를 넘겨 웹 서버만 부르고,
// 관리자만 보는 값이라 캐시하지 않는다. api가 요청마다 관리자인지 다시 본다. 서버 컴포넌트와 서버 함수에서만 쓴다.
import { callWithSession } from "./account";
import type { components } from "./api-schema";

export type AdminMembers = components["schemas"]["AdminMembers"];
export type AdminMember = components["schemas"]["AdminMembersMember"];
export type AdminMemberDetail = components["schemas"]["AdminMembersDetail"];
export type MemberRole = AdminMember["role"];

/** 목록 거르기. 화면 주소의 쿼리(?filter=kakao)와 api 쿼리를 잇는다 */
export const MEMBER_FILTERS = [
  { key: "all", label: "전체", query: "" },
  { key: "kakao", label: "카카오", query: "provider=KAKAO" },
  { key: "google", label: "구글", query: "provider=GOOGLE" },
  { key: "admin", label: "관리자", query: "role=ADMIN" },
] as const;
export type MemberFilter = (typeof MEMBER_FILTERS)[number]["key"];

export function memberFilterOf(value: unknown): MemberFilter {
  return MEMBER_FILTERS.find((f) => f.key === value)?.key ?? "all";
}

/** 쪽 번호(0부터). 숫자가 아니거나 음수면 0 */
export function memberPageOf(value: unknown): number {
  const page = typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(page) && page > 0 ? page : 0;
}

/**
 * 읽은 결과.
 * - denied: 로그인하지 않았거나(401) 관리자가 아니다(403). 화면은 없는 주소처럼 보인다
 * - missing: 그 회원이 없다(한 명 보기만)
 * - error: api에 닿지 못했거나 api가 실패했다
 */
export type Read<T> = { state: "ok"; value: T } | { state: "denied" } | { state: "missing" } | { state: "error" };

async function read<T>(path: string): Promise<Read<T>> {
  const res = await callWithSession(path);
  if (res === null || (res !== "unreachable" && (res.status === 401 || res.status === 403))) return { state: "denied" };
  if (res !== "unreachable" && res.status === 404) return { state: "missing" };
  if (res === "unreachable" || !res.ok) return { state: "error" };
  try {
    return { state: "ok", value: (await res.json()) as T };
  } catch (e) {
    console.warn(`[admin] ${path} 응답 형식 오류:`, e instanceof Error ? e.message : e);
    return { state: "error" };
  }
}

export function readAdminMembers(filter: MemberFilter, page: number): Promise<Read<AdminMembers>> {
  const query = MEMBER_FILTERS.find((f) => f.key === filter)?.query ?? "";
  return read(`/api/admin/members?${query ? `${query}&` : ""}page=${page}`);
}

export function readAdminMember(id: number): Promise<Read<AdminMemberDetail>> {
  return read(`/api/admin/members/${id}`);
}

/**
 * 회원에게 한 일의 결과. 실패한 까닭은 api가 준 것(409 self·admin-target·not-admin, 404 not-found)이거나
 * denied(관리자가 아니게 됨), failed(api에 닿지 못했거나 실패)다
 */
export type MemberActionResult =
  | { ok: true }
  | { ok: false; reason: "self" | "admin-target" | "not-admin" | "not-found" | "denied" | "failed" };

const REASONS = ["self", "admin-target", "not-admin", "not-found"] as const;

export async function changeMember(path: string, init: RequestInit): Promise<MemberActionResult> {
  const res = await callWithSession(path, init);
  if (res === null) return { ok: false, reason: "denied" };
  if (res === "unreachable") return { ok: false, reason: "failed" };
  if (res.ok) return { ok: true };
  if (res.status === 401 || res.status === 403) return { ok: false, reason: "denied" };
  if (res.status === 404 || res.status === 409) {
    const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
    const reason = REASONS.find((r) => r === body?.error);
    if (reason) return { ok: false, reason };
  }
  console.warn(`[admin] ${init.method} ${path} 실패: ${res.status}`);
  return { ok: false, reason: "failed" };
}
