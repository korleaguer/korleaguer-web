"use server";

import {
  changeMember,
  readAdminMember,
  type AdminMemberDetail,
  type MemberActionResult,
  type MemberRole,
  type Read,
} from "@/lib/adminMembers";

// 관리자 회원 관리 화면의 서버 함수(korleaguer-server#528). 서버 함수는 누구나 부를 수 있는 주소라, 여기서는 번호만 확인하고
// 관리자인지는 api가 요청마다 계정 표에서 다시 본다(브라우저가 보낸 세션 쿠키를 넘긴다). 작업 기록도 api가 남긴다.

function memberPath(id: number): string {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("회원 번호가 아니에요");
  return `/api/admin/members/${id}`;
}

/** 한 명 자세히 */
export async function loadMember(id: number): Promise<Read<AdminMemberDetail>> {
  memberPath(id);
  return readAdminMember(id);
}

/** 그 회원의 모든 기기 로그아웃 */
export async function disconnectMember(id: number): Promise<MemberActionResult> {
  return changeMember(`${memberPath(id)}/sessions`, { method: "DELETE" });
}

/** 대리 탈퇴: 계정·내 선수·로그인을 지우고 카카오 연결을 끊는다. 되돌릴 수 없다 */
export async function withdrawMember(id: number): Promise<MemberActionResult> {
  return changeMember(memberPath(id), { method: "DELETE" });
}

/** 관리자 지정(ADMIN)·해제(USER) */
export async function changeMemberRole(id: number, role: MemberRole): Promise<MemberActionResult> {
  if (role !== "ADMIN" && role !== "USER") throw new Error("역할이 아니에요");
  return changeMember(`${memberPath(id)}/role`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role }),
  });
}
