import Link from "next/link";
import type { WinterMoveLatest } from "@/lib/api";
import { formatMonthDay } from "@/lib/format";
import { MOVE_DOT, MOVE_LABEL } from "@/lib/winterMoves";
import Chevron from "@/components/Chevron";
import TeamDisc from "@/components/TeamDisc";

/**
 * 선수 페이지 머리 카드 바로 아래 '이번 겨울 이적 소식' 한 줄 카드(사용자 12-13 시안 '추천대로', 이슈 #564).
 * 홈 '이번 겨울 이적 소식' 카드(WinterMovesCard) 줄과 같은 모양이다: '● 트레이드설 · 12월 10일'(점 + 글자) | [흐린 지금 팀 로고] › [거론 팀 로고].
 * 머리 카드에 사진과 이름이 있어 사진·이름은 빼고, 대신 맨 위에 흐린 '이번 겨울 이적 소식 · 기사 n건'을 둔다.
 * 홈 카드와 같은 재료(GET /api/home의 moves)라 비시즌에, 최근 14일 안 소식이 있는 선수만 선다. 누르면 그 선수의 이적 소식 페이지
 */
export default function PlayerMoveCard({ move, stories }: { move: WinterMoveLatest; stories: number }) {
  // 로고는 그림이라 화면 낭독기는 이 글자로 읽는다(홈 카드와 같은 말)
  const route = move.toTeamKo
    ? `${move.teamKo ? `${move.teamKo}에서 ` : ""}${move.toTeamKo}`
    : `${move.teamKo ? `${move.teamKo}, ` : ""}거론된 팀 없음`;
  return (
    <Link
      href={`/moves/${move.playerId}`}
      className="card press-soft flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 lg:px-5"
    >
      <span className="min-w-0 grow basis-[min(9rem,100%)]">
        <span className="block text-caption text-muted tabular-nums">
          이번 겨울 이적 소식{stories > 0 && <span className="whitespace-nowrap"> · 기사 {stories}건</span>}
        </span>
        <span className="mt-0.5 block text-body tabular-nums">
          <span className="whitespace-nowrap">
            <span aria-hidden className={`mr-1.5 inline-block size-[7px] rounded-full align-middle ${MOVE_DOT[move.kind]}`} />
            <span className="font-semibold">{MOVE_LABEL[move.kind]}</span>
          </span>{" "}
          <span className="whitespace-nowrap text-muted">· {formatMonthDay(move.date)}</span>
        </span>
        <span className="sr-only">, {route}</span>
      </span>
      <span aria-hidden className="ml-auto flex shrink-0 items-center gap-1">
        <TeamDisc team={move.team} faded />
        <Chevron small />
        <TeamDisc team={move.toTeam} />
      </span>
    </Link>
  );
}
