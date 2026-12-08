// 관리자 '기사·번역' 화면의 버튼이 서버 함수를 부르고 결과를 한 가지 모양으로 받는 도우미
import { callAction } from "@/lib/callAction";
import type { Read } from "@/lib/adminContentShared";

/** 성공이면 값, 실패면 화면에 보일 한 줄 */
export type Ran<T> = { ok: true; data: T } | { ok: false; message: string; notFound?: boolean };

export async function run<T>(action: () => Promise<Read<T>>): Promise<Ran<T>> {
  const called = await callAction(action);
  if (!called.ok) {
    return {
      ok: false,
      message: called.failure === "stale" ? "새 버전이 나왔습니다. 페이지를 새로 고쳐 주세요" : "서버에 닿지 못했습니다. 다시 해 주세요",
    };
  }
  const read = called.value;
  switch (read.state) {
    case "ok":
      return { ok: true, data: read.data };
    case "denied":
      return { ok: false, message: "관리자로 로그인되어 있지 않습니다. 다시 로그인해 주세요" };
    case "error":
      return { ok: false, message: "서버가 답하지 않았습니다. 다시 해 주세요" };
    case "failed":
      return { ok: false, message: failedMessage(read.status, read.message), notFound: read.status === 404 };
  }
}

/** api가 거절한 까닭(영어 코드)을 화면 말로 */
function failedMessage(status: number, message: string): string {
  if (status === 404) return "이미 없어졌습니다. 페이지를 새로 고쳐 주세요";
  if (message === "invalid host") return "사이트 주소가 맞지 않습니다. 'example.com'처럼 적어 주세요";
  if (message.startsWith("days must be")) return "기간이 맞지 않습니다";
  if (message.startsWith("titleKo must be")) return "번역은 1자에서 100자까지 적을 수 있습니다";
  if (message === "query too long") return "찾을 글자가 너무 깁니다";
  return "요청이 맞지 않습니다";
}
