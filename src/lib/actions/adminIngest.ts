"use server";

// 관리자 '수집·데이터' 화면의 버튼들. api가 요청마다 관리자인지 다시 보고, 바꾸는 요청은 관리자 작업 기록(admin_audit)에 남긴다.
import {
  clearResponseCaches,
  deleteMlbAsk,
  refetchPhoto,
  startIngest,
  type RefetchResult,
  type StartKind,
} from "@/lib/adminIngest";

// 서버 함수는 화면을 거치지 않고도 부를 수 있는 주소라, 받은 값이 api 주소에 들어가기 전에 여기서 모양을 본다(korleaguer-web#509).
// "../"가 든 값을 그대로 넣으면 웹 서버가 수집 주소가 아닌 다른 api 주소를 부른다. 회원 관리(actions/adminMembers.ts)와 같은 방식이다.
const START_KINDS: readonly StartKind[] = ["players", "season", "games", "catch-up"];

export async function startIngestAction(kind: StartKind, param?: string) {
  if (!START_KINDS.includes(kind)) throw new Error("수집 종류가 아니에요");
  if (param !== undefined && typeof param !== "string") throw new Error("시즌·날짜가 아니에요");
  return startIngest(kind, param);
}

export async function refetchPhotoAction(key: string): Promise<RefetchResult> {
  // "."과 ".."는 주소에 넣으면 한 칸 위 주소가 된다(encodeURIComponent가 점은 바꾸지 않는다)
  if (typeof key !== "string" || key === "" || key === "." || key === "..") throw new Error("사진 이름이 아니에요");
  return refetchPhoto(key);
}

export async function clearCachesAction(): Promise<boolean> {
  return clearResponseCaches();
}

export async function deleteMlbAskAction(id: number): Promise<boolean> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("물음 번호가 아니에요");
  return deleteMlbAsk(id);
}
