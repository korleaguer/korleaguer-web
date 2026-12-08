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

export async function startIngestAction(kind: StartKind, param?: string) {
  return startIngest(kind, param);
}

export async function refetchPhotoAction(key: string): Promise<RefetchResult> {
  return refetchPhoto(key);
}

export async function clearCachesAction(): Promise<boolean> {
  return clearResponseCaches();
}

export async function deleteMlbAskAction(id: number): Promise<boolean> {
  return deleteMlbAsk(id);
}
