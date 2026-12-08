import type { MoveKind, WinterMoves, WinterMoveStory } from "@/lib/api";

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

/** 이적 소식 페이지의 한 묶음: 같은 선수 · 같은 종류 · 같은 거론 팀 기사들(늦은 순) */
export interface MoveGroup {
  /** 주소 ?g=에 쓰는 이름: '종류.거론 팀'(팀이 없으면 '종류.') */
  key: string;
  kind: MoveKind;
  toTeamKo: string | null;
  /** 줄 앞 로고 칸의 팀. 소문·계약은 거론된 팀, 팀 영입은 그 선수의 지금 팀. 모르면 null('?') */
  logoTeam: string | null;
  /** 가장 늦은 기사 날짜 */
  latest: string;
  stories: WinterMoveStory[];
}

/** 이적 소식 페이지의 선수 한 명. 묶음은 가장 늦은 기사 순 */
export interface MovePlayer {
  playerId: number;
  nameKo: string;
  groups: MoveGroup[];
}

/**
 * 홈 응답의 이적 소식(moves)을 선수마다 묶는다(UX-DIRECTION §4 12-08 '긴 목록은 페이지로', 이슈 #483).
 * 선수 순서는 홈 카드 순서(players, 소식이 늦은 순)를 먼저, 카드에 없는 선수(팀 영입뿐이거나 14일보다 오래된 소식)는
 * 가장 늦은 기사 순으로 뒤에 둔다. currentTeam은 선수 목록(/api/players)의 지금 소속이다.
 */
export function groupMoves(moves: WinterMoves, currentTeam: (playerId: number) => string | null): MovePlayer[] {
  const byPlayer = new Map<number, WinterMoveStory[]>();
  for (const s of moves.stories) byPlayer.set(s.playerId, [...(byPlayer.get(s.playerId) ?? []), s]);
  const cardOrder = moves.players.map((p) => p.playerId);
  const rank = (id: number) => (cardOrder.includes(id) ? cardOrder.indexOf(id) : cardOrder.length);
  // stories가 늦은 순이라 선수마다 첫 기사가 가장 늦다
  const ids = [...byPlayer.keys()].sort(
    (a, b) => rank(a) - rank(b) || byPlayer.get(b)![0].date.localeCompare(byPlayer.get(a)![0].date),
  );
  return ids.map((playerId) => {
    const stories = byPlayer.get(playerId)!;
    const groups = new Map<string, MoveGroup>();
    for (const s of stories) {
      const key = `${s.kind}.${s.toTeam ?? ""}`;
      const g = groups.get(key);
      if (g) {
        g.stories.push(s);
        continue;
      }
      const logoTeam = s.kind === "TEAM_ADDITION" ? currentTeam(playerId) : s.toTeam;
      groups.set(key, { key, kind: s.kind, toTeamKo: s.toTeamKo, logoTeam, latest: s.date, stories: [s] });
    }
    return { playerId, nameKo: stories[0].nameKo, groups: [...groups.values()] };
  });
}
