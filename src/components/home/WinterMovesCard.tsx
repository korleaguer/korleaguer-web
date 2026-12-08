import Link from "next/link";
import type { WinterMoveLatest, WinterMoves } from "@/lib/api";
import { formatMonthDay } from "@/lib/format";
import { MOVE_DOT, MOVE_LABEL } from "@/lib/winterMoves";
import Chevron from "@/components/Chevron";
import PlayerAvatar from "@/components/PlayerAvatar";
import Section from "@/components/Section";
import TeamDisc from "@/components/TeamDisc";

/** 카드에 두는 줄 수. 더 많으면 '모두 ›' 페이지에서 본다 */
const SHOWN = 3;

/**
 * 비시즌 홈 맨 위 '이번 겨울 이적 소식'(사용자 12-06 시안 R1, UX-DIRECTION §4 12-06). 포스팅 카드 자리에 둔다.
 * 줄마다 사진 · 이름, 그 아래 '● 트레이드설 · 12월 6일'(점 + 글자, 보라 = 이적설·초록 = 계약), 오른쪽에
 * [흐린 지금 팀 로고] › [거론 팀 로고]를 같은 원 칸에 둔다(거론 팀이 없으면 '?'). 뜻은 점과 글자가 맡고, 화살표 색·점선은 쓰지 않는다.
 * 떠나는 팀은 흑백으로 흐리게 해서 한 줄의 팀 색은 사진 원과 거론 팀 로고 둘이다.
 * 서버가 최근 14일 안 소식이 있는 선수만 주므로 0명이면 카드를 두지 않는다. 세 줄까지 두고, 줄을 누르면 그 선수의
 * 이적 소식 페이지(/moves/선수), '모두 ›'를 누르면 전체 이적 소식 페이지(/moves)로 간다. 예전에는 아래 창이었는데
 * 긴 목록이라 임시창처럼 보였다(사용자 12-08, UX-DIRECTION §4 12-08). PC(lg)는 세 줄을 한 줄 세 칸으로 둔다.
 */
export default function WinterMovesCard({ moves }: { moves: WinterMoves }) {
  if (moves.players.length === 0) return null;
  return (
    <Section
      id="winter-moves-title"
      title="이번 겨울 이적 소식"
      aside={
        <Link
          href="/moves"
          className="press tap-target inline-flex items-center gap-0.5 whitespace-nowrap text-label text-accent-ink hover:underline"
        >
          모두
          <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 3 5 5-5 5" />
          </svg>
        </Link>
      }
    >
      <ul className="card divide-y divide-line px-4 lg:grid lg:grid-cols-3 lg:gap-x-6 lg:divide-y-0 lg:px-5">
        {moves.players.slice(0, SHOWN).map((p, i) => (
          <li key={p.playerId} className={i > 0 ? "lg:border-l lg:border-line lg:pl-6" : undefined}>
            <MoveLine player={p} first={i === 0} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** 카드 한 줄: 사진 · 이름 / '● 종류 · 날짜' | [지금 팀] › [거론 팀] */
function MoveLine({ player: p, first }: { player: WinterMoveLatest; first: boolean }) {
  const date = formatMonthDay(p.date);
  // 로고는 그림이라 화면 낭독기는 이 글자로 읽는다: '김혜성, 트레이드설, 12월 6일, LA 다저스에서 텍사스'
  const route = p.toTeamKo
    ? `${p.teamKo ? `${p.teamKo}에서 ` : ""}${p.toTeamKo}`
    : `${p.teamKo ? `${p.teamKo}, ` : ""}거론된 팀 없음`;
  return (
    <Link href={`/moves/${p.playerId}`} className="@container press-soft flex w-full items-center gap-3 py-3 text-left">
      {/* 이니셜 원은 지금 팀 색이다. 계약 줄의 team은 계약 전 소속이라 계약한 팀을 쓴다 */}
      <PlayerAvatar
        nameKo={p.nameKo}
        photoUrl={p.photo}
        teamAbbr={p.kind === "SIGNED" ? (p.toTeam ?? p.team) : p.team}
        photoTeamAbbr={p.photoTeam}
        size={44}
        eager={first}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-heading">{p.nameKo}</span>
        <span className="mt-0.5 block truncate text-caption tabular-nums">
          <span aria-hidden className={`mr-1.5 inline-block size-[7px] rounded-full align-middle ${MOVE_DOT[p.kind]}`} />
          <span className="font-semibold">{MOVE_LABEL[p.kind]}</span>
          <span className="text-muted"> · {date}</span>
        </span>
        <span className="sr-only">, {route}</span>
      </span>
      <span aria-hidden className="flex shrink-0 items-center gap-1">
        <TeamDisc team={p.team} faded />
        <Chevron small />
        <TeamDisc team={p.toTeam} />
      </span>
    </Link>
  );
}
