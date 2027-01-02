import Link from "next/link";
import type { WinterMoveLatest } from "@/lib/api";
import { formatMonthDay } from "@/lib/format";
import { MOVE_DOT, MOVE_LABEL } from "@/lib/winterMoves";
import Chevron from "@/components/Chevron";
import TeamDisc from "@/components/TeamDisc";

/**
 * 선수 페이지 머리 카드 바로 아래 '이번 겨울 이적 소식' 카드(사용자 12-13 시안 '추천대로', 이슈 #564).
 * 맨 위 흐린 '이번 겨울 이적 소식 · 기사 n건' / '● 트레이드설 · 12월 10일' (거론 팀이 있을 때만 오른쪽 끝에 작은 [흐린 지금 팀 로고] › [거론 팀 로고])
 * / 무슨 소식인지 한 문장(기사 AI 요약, 두 줄까지) · ›. 머리 카드에 사진과 이름이 있어 사진·이름은 뺀다.
 * 문장과 로고 규칙은 홈 카드(WinterMovesCard, 사용자 2027-01-02)와 같다: 종류와 날짜만으로는 무슨 소식인지 몰라 누를 마음이 생기지 않고,
 * 거론 팀이 없을 때의 '?'는 뜻이 없다.
 * 홈 카드와 같은 재료(GET /api/home의 moves)라 비시즌에, 최근 14일 안 소식이 있는 선수만 선다. 누르면 그 선수의 이적 소식 페이지
 */
export default function PlayerMoveCard({ move, stories }: { move: WinterMoveLatest; stories: number }) {
  return (
    <Link
      href={`/moves/${move.playerId}`}
      className="@container card press-soft relative flex items-center gap-x-3 px-4 py-3 lg:px-5"
    >
      <span className="min-w-0 grow">
        <span className="block text-caption text-muted tabular-nums">
          이번 겨울 이적 소식{stories > 0 && <span className="whitespace-nowrap"> · 기사 {stories}건</span>}
        </span>
        {/* 큰 글씨에서 한 줄에 다 들어가지 않으면 팀 로고가 덩어리째 다음 줄로 내려간다 */}
        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-body tabular-nums">
            <span className="whitespace-nowrap">
              <span aria-hidden className={`mr-1.5 inline-block size-[7px] rounded-full align-middle ${MOVE_DOT[move.kind]}`} />
              <span className="font-semibold">{MOVE_LABEL[move.kind]}</span>
            </span>{" "}
            <span className="whitespace-nowrap text-muted">· {formatMonthDay(move.date)}</span>
          </span>
          {move.toTeamKo && (
            <>
              {/* 로고는 그림이라 화면 낭독기는 이 글자로 읽는다: '샌프란시스코에서 시애틀' */}
              <span className="sr-only">
                , {move.teamKo && `${move.teamKo}에서 `}
                {move.toTeamKo}
              </span>
              <span aria-hidden className="ml-auto inline-flex shrink-0 items-center gap-0.5 self-center">
                {move.team && (
                  <>
                    <TeamDisc team={move.team} faded small />
                    <Chevron small />
                  </>
                )}
                <TeamDisc team={move.toTeam} small />
              </span>
            </>
          )}
        </span>
        {/* 글자를 키우면 한 줄에 몇 글자 안 들어가 두 줄로는 뜻이 끊기므로 다섯 줄까지 보인다(홈 카드와 같다) */}
        {move.sentence && (
          <span className="mt-0.5 flex items-center justify-between gap-x-3">
            <span className="line-clamp-2 min-w-0 text-body @max-[15rem]:line-clamp-5">{move.sentence}</span>
            <Chevron />
          </span>
        )}
      </span>
      {!move.sentence && <Chevron />}
    </Link>
  );
}
