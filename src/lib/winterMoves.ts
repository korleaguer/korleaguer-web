import type { MoveKind } from "@/lib/api";

/** 이적 소식 종류 이름. 서버가 기사마다 AI로 고른다(korleaguer-server#504) */
export const MOVE_LABEL: Record<MoveKind, string> = {
  TRADE_RUMOR: "트레이드설",
  FA_RUMOR: "이적설",
  SIGNED: "계약",
  TEAM_ADDITION: "팀 영입",
};

/** 점 색: 보라 = 이적설(포스팅 '협상 중'과 같은 이적 신호), 초록 = 계약, 팀 영입은 흐린 회색(UX-DIRECTION §4 12-06) */
export const MOVE_DOT: Record<MoveKind, string> = {
  TRADE_RUMOR: "bg-fa-fg",
  FA_RUMOR: "bg-fa-fg",
  SIGNED: "bg-success-fg",
  TEAM_ADDITION: "bg-muted",
};
