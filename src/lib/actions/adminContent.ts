"use server";

// 관리자 '기사·번역' 화면의 버튼이 부르는 서버 함수. 브라우저가 아무 값이나 보낼 수 있으니 모양만 확인하고 api에 넘긴다
// (권한과 값은 api가 다시 확인한다: 관리자가 아니면 403, 맞지 않는 값은 400).
import {
  MAX_BLOCK_DAYS,
  MAX_QUERY,
  MAX_TITLE_KO,
  blockHost,
  correctTitle,
  deleteDestination,
  hideArticle,
  readArticles,
  readTitles,
  resummarizeArticle,
  unblockHost,
  unhideArticle,
  type ArticleFilter,
  type Read,
} from "@/lib/adminContent";

const BAD: Read<never> = { state: "failed", status: 400, message: "bad request" };
const isId = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

export async function loadMoreArticles(filter: ArticleFilter, before: number) {
  if (!isId(before) || typeof filter !== "object" || filter === null) return BAD;
  const { subject, publisher, givenUp, hidden } = filter;
  if ((subject !== null && !isText(subject, 50)) || (publisher !== null && !isText(publisher, 100))) return BAD;
  return readArticles({ subject, publisher, givenUp: givenUp === true, hidden: hidden === true }, before);
}

export async function hide(id: number) {
  return isId(id) ? hideArticle(id) : BAD;
}

export async function unhide(id: number) {
  return isId(id) ? unhideArticle(id) : BAD;
}

export async function resummarize(id: number) {
  return isId(id) ? resummarizeArticle(id) : BAD;
}

export async function removeDestination(id: number) {
  return isId(id) ? deleteDestination(id) : BAD;
}

export async function block(host: string, days: number) {
  if (!isText(host, 253) || !Number.isInteger(days) || days < 1 || days > MAX_BLOCK_DAYS) return BAD;
  return blockHost(host, days);
}

export async function unblock(host: string) {
  // host는 api 주소 끝에 붙는다. "."과 ".."은 주소가 정리되며 다른 관리자 주소(/api/admin/content/)를 부르게 되므로 받지 않는다(#515)
  if (!isText(host, 253) || host === "" || host === "." || host === "..") return BAD;
  return unblockHost(host);
}

export async function loadMoreTitles(q: string | null, before: number) {
  if (!isId(before) || (q !== null && !isText(q, MAX_QUERY))) return BAD;
  return readTitles(q, before);
}

export async function correct(id: number, titleKo: string) {
  // 앞뒤 공백을 지운 뒤의 길이는 api가 본다
  return isId(id) && isText(titleKo, MAX_TITLE_KO * 2) ? correctTitle(id, titleKo) : BAD;
}
