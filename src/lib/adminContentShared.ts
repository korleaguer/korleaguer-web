// 관리자 '기사·번역' 화면(korleaguer-server#534)의 응답 타입과 화면 이름. 서버 코드가 없어 클라이언트 부품도 쓴다
import type { components } from "./api-schema";

export type AdminArticle = components["schemas"]["AdminContentArticle"];
export type AdminArticles = components["schemas"]["AdminContentArticles"];
export type AdminBlockedHost = components["schemas"]["AdminContentBlockedHost"];
export type AdminTitle = components["schemas"]["AdminContentTitle"];
export type AdminTitles = components["schemas"]["AdminContentHighlightTitles"];
export type Resummary = components["schemas"]["AdminContentResummary"];

/** 기사 목록 거르기. 빈 값은 거르지 않는다 */
export interface ArticleFilter {
  subject: string | null;
  publisher: string | null;
  givenUp: boolean;
  hidden: boolean;
}

/** 서버가 받는 길이(api AdminContentController)와 같다 */
export const MAX_TITLE_KO = 100;
export const MAX_QUERY = 50;
export const MAX_BLOCK_DAYS = 365;
/**
 * 읽은 결과. denied는 로그인하지 않았거나(401) 관리자가 아니다(403), error는 api에 닿지 못했거나 api가 실패했다.
 * failed는 api가 400·404로 거절했다(message는 api가 준 까닭)
 */
export type Read<T> = { state: "ok"; data: T } | { state: "denied" } | { state: "error" } | { state: "failed"; status: number; message: string };

/**
 * 이적 소식 종류(api NewsArticle.MoveKind) → 화면 이름. RELEASE_RUMOR는 서버가 곧 더할 종류다(이슈 #569).
 * 표에 없는 값은 화면이 값을 그대로 보인다(ArticleDetail)
 */
export const MOVE_KIND: Record<NonNullable<AdminArticle["moveKind"]> | "RELEASE_RUMOR", string> = {
  TRADE_RUMOR: "트레이드 소문",
  FA_RUMOR: "FA 소문",
  SIGNED: "계약",
  TEAM_ADDITION: "구단 영입",
  RELEASE_RUMOR: "방출 소문",
};

/** 요약 다시 만들기 결과(api NewsEnricher.Outcome) → 화면 이름 */
export const RESUMMARY_OUTCOME: Record<Resummary["outcome"], string> = {
  DONE: "새 요약을 붙였습니다",
  FAILED: "요약하지 못했습니다(시도 1번으로 셉니다)",
  WAIT: "AI 서비스가 답하지 않았습니다",
  SKIP: "지금은 이 사이트를 읽지 않습니다",
  OFF: "해 보지 않았습니다",
};
