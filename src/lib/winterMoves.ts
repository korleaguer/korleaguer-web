import type { MoveKind, WinterMoves, WinterMoveStory } from "@/lib/api";

/**
 * 화면이 이름과 점 색을 아는 종류: 서버 명세의 종류 + 서버가 곧 더할 '방출설'(RELEASE_RUMOR, 이슈 #569).
 * 명세에 오르기 전에 웹이 먼저 나가야 서버 배포 직후에도 이름표가 비지 않는다. 명세에 오른 뒤에도 이 타입은 그대로 맞다
 */
type KnownMoveKind = MoveKind | "RELEASE_RUMOR";

/** 이적 소식 종류 이름. 서버가 기사마다 AI로 고른다(korleaguer-server#504) */
export const MOVE_LABEL: Record<KnownMoveKind, string> = {
  TRADE_RUMOR: "트레이드설",
  FA_RUMOR: "이적설",
  SIGNED: "계약",
  TEAM_ADDITION: "팀 영입",
  RELEASE_RUMOR: "방출설",
};

/**
 * 점 색: 보라 = 이적설(포스팅 '협상 중'과 같은 이적 신호), 초록 = 계약, 팀 영입은 흐린 회색(UX-DECISIONS '홈'의 이적 소식 카드),
 * 빨강 = 방출설(UX-DIRECTION §3 색 '빨강 = 위기')
 */
export const MOVE_DOT: Record<KnownMoveKind, string> = {
  TRADE_RUMOR: "bg-fa-fg",
  FA_RUMOR: "bg-fa-fg",
  SIGNED: "bg-success-fg",
  TEAM_ADDITION: "bg-muted",
  RELEASE_RUMOR: "bg-danger-fg",
};

/** 화면이 아는 종류인가. 서버가 웹보다 먼저 새 종류를 내보내면 이름표·점 색이 없어 그 소식을 빼는 데 쓴다 */
export function isKnownMoveKind(kind: string): kind is KnownMoveKind {
  return Object.hasOwn(MOVE_LABEL, kind);
}

/**
 * 홈 응답의 이적 소식에서 화면이 모르는 종류를 뺀다. 이름표 없이 '· 12월 6일'만 남은 줄은 무슨 소식인지 알 수 없어서
 * 줄째 뺀다. 모두 빠지면 players가 비어 홈 카드는 그리지 않고 /moves는 빈 화면 안내를 보인다
 */
export function knownMovesOnly(moves: WinterMoves): WinterMoves {
  return {
    ...moves,
    players: moves.players.filter((p) => isKnownMoveKind(p.kind)),
    stories: moves.stories.filter((s) => isKnownMoveKind(s.kind)),
  };
}

/** 이적 소식 페이지의 한 묶음: 같은 선수 · 같은 종류 · 같은 거론 팀 기사들(늦은 순) */
export interface MoveGroup {
  /** 주소 ?g=에 쓰는 이름: '종류.거론 팀'(팀이 없으면 '종류.') */
  key: string;
  kind: MoveKind;
  toTeamKo: string | null;
  /** 거론된 팀(로고). 없으면 null이고 로고를 두지 않는다 */
  toTeam: string | null;
  /** 가장 늦은 기사 날짜 */
  latest: string;
  /** 무슨 소식인지 한 문장(기사 AI 요약, 홈 카드와 같은 문장). 서버가 선수마다 가장 최근 이적 소식 하나에만 주므로 그 묶음에만 있다 */
  sentence: string | null;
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
 * 가장 늦은 기사 순으로 뒤에 둔다.
 */
export function groupMoves(moves: WinterMoves): MovePlayer[] {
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
    const card = moves.players.find((p) => p.playerId === playerId);
    const groups = new Map<string, MoveGroup>();
    for (const s of stories) {
      const key = `${s.kind}.${s.toTeam ?? ""}`;
      const g = groups.get(key);
      if (g) {
        g.stories.push(s);
        continue;
      }
      const sentence = card && card.kind === s.kind && card.toTeam === s.toTeam ? card.sentence : null;
      groups.set(key, { key, kind: s.kind, toTeamKo: s.toTeamKo, toTeam: s.toTeam, latest: s.date, sentence, stories: [s] });
    }
    return { playerId, nameKo: stories[0].nameKo, groups: [...groups.values()] };
  });
}
