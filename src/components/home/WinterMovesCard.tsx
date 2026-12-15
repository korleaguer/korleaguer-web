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
  // 큰 글씨(앱 글자 배율)에서는 로고 원·화살표·여백이 함께 커져 이름 칸이 없어진다(2배 375px에서 이름 한 글자, 날짜 '..', 이슈 #545).
  // 그래서 이름 칸이 8rem(가장 긴 '● 트레이드설 · 12월 17일'이 7.95rem)보다 좁아지면 로고 묶음만 다음 줄 오른쪽으로
  // 내린다(flex-wrap). 보통 글씨 휴대폰(360px 이상)은 자리가 남아 한 줄 그대로다. 이름 칸의 출발 폭은 사진 옆 남은 폭을 넘지 않게 해서
  // 아주 좁아도 이름이 사진 아래로 내려가지 않는다. PC(lg)는 한 줄 세 칸이 같은 모양이어야 해서(칸마다 폭이 조금 달라 한 칸만 내려갈 수
  // 있다) 내리지 않는다.
  // relative: 줄을 위 '모두 ›'의 넓힌 누름 영역(44px, 카드 위 2px까지 내려온다)보다 위에 그려, 첫 줄 위쪽 끝을 누르면 줄이 눌리게 한다
  // (이슈 #630 화면 시험). 줄 안 숨은 글자(sr-only)도 줄을 기준으로 자리를 잡는다
  return (
    <Link
      href={`/moves/${p.playerId}`}
      className="@container press-soft relative flex w-full flex-wrap items-center gap-x-3 gap-y-2 py-3 text-left lg:flex-nowrap"
    >
      {/* 이니셜 원은 지금 팀 색이다. 계약 줄의 team은 계약 전 소속이라 계약한 팀을 쓴다 */}
      <PlayerAvatar
        nameKo={p.nameKo}
        photoUrl={p.photo}
        teamAbbr={p.kind === "SIGNED" ? (p.toTeam ?? p.team) : p.team}
        photoTeamAbbr={p.photoTeam}
        size={44}
        eager={first}
      />
      <span className="min-w-0 grow basis-[min(8rem,100%-44px-0.75rem)]">
        <span className="block truncate text-heading">{p.nameKo}</span>
        {/* 큰 글씨에서 이름 칸보다 길면 '● 종류'와 '· 날짜' 사이에서 둘째 줄로 내린다(날짜가 '12…'로 잘리지 않게). 덩어리 안에서는
            줄을 나누지 않는다. PC(lg)는 세 칸 높이를 맞추려고 예전처럼 한 줄로 자른다 */}
        <span className="mt-0.5 block overflow-hidden text-ellipsis text-caption tabular-nums lg:truncate">
          <span className="whitespace-nowrap">
            <span aria-hidden className={`mr-1.5 inline-block size-[7px] rounded-full align-middle ${MOVE_DOT[p.kind]}`} />
            <span className="font-semibold">{MOVE_LABEL[p.kind]}</span>
          </span>{" "}
          <span className="whitespace-nowrap text-muted">· {date}</span>
        </span>
        <span className="sr-only">, {route}</span>
      </span>
      <span aria-hidden className="ml-auto flex shrink-0 items-center gap-1">
        <TeamDisc team={p.team} faded />
        <Chevron small />
        <TeamDisc team={p.toTeam} />
      </span>
    </Link>
  );
}
