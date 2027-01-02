import Link from "next/link";
import type { WinterMoveLatest, WinterMoves } from "@/lib/api";
import { formatMonthDay } from "@/lib/format";
import { MOVE_DOT, MOVE_LABEL } from "@/lib/winterMoves";
import Chevron from "@/components/Chevron";
import PlayerAvatar from "@/components/PlayerAvatar";
import Section from "@/components/Section";
import TeamDisc from "@/components/TeamDisc";

/** 카드에 두는 줄 수. 더 많으면 '전체 보기 ›' 페이지에서 본다 */
const SHOWN = 3;

/**
 * 비시즌 홈 맨 위 '이번 겨울 이적 소식'(사용자 2027-01-02 시안 4안, UX-DECISIONS '홈', 이슈 #690). 포스팅 카드 자리에 둔다.
 * 줄마다 사진 · [이름 ● 트레이드설 · 1월 2일] / 무슨 소식인지 한 문장(기사 AI 요약, 두 줄까지, PC는 끝까지) · ›. 점 색은 보라 = 이적설, 초록 = 계약,
 * 빨강 = 방출설이다. 거론된 팀이 있을 때만 이름 줄 오른쪽 끝에 작은 [흐린 지금 팀 로고] › [거론 팀 로고]를 둔다.
 * 떠나는 팀은 흑백으로 흐리게 해서 한 줄의 팀 색은 사진 원과 거론 팀 로고 둘이다.
 * 서버가 최근 14일 안 소식이 있는 선수만 주므로 0명이면 카드를 두지 않는다. 세 줄까지 두고, 줄을 누르면 그 선수의
 * 이적 소식 페이지(/moves/선수), '전체 보기 ›'를 누르면 전체 이적 소식 페이지(/moves)로 간다. PC(lg)는 세 줄을 한 줄 세 칸으로 둔다.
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
          전체 보기
          <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 3 5 5-5 5" />
          </svg>
        </Link>
      }
    >
      {/* PC 칸 사이 선은 칸 안이 아니라 간격 가운데에 그린다. 칸 안에 두면 첫 칸만 25px 넓어 로고 수가 칸마다 달라진다 */}
      <ul className="card divide-y divide-line px-4 lg:grid lg:grid-cols-3 lg:gap-x-12 lg:divide-y-0 lg:px-5">
        {moves.players.slice(0, SHOWN).map((p, i) => (
          <li key={p.playerId} className={i > 0 ? "lg:relative lg:before:absolute lg:before:inset-y-0 lg:before:-left-6 lg:before:border-l lg:before:border-line" : undefined}>
            <MoveLine player={p} first={i === 0} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** 카드 한 줄: 사진 · [이름 ● 종류 · 날짜 (지금 팀 › 거론 팀)] / 한 문장 · › */
function MoveLine({ player: p, first }: { player: WinterMoveLatest; first: boolean }) {
  // relative: 줄을 위 '모두 ›'의 넓힌 누름 영역(44px, 카드 위 2px까지 내려온다)보다 위에 그려, 첫 줄 위쪽 끝을 누르면 줄이 눌리게 한다
  // (이슈 #630 화면 시험). 줄 안 숨은 글자(sr-only)도 줄을 기준으로 자리를 잡는다
  return (
    <Link
      href={`/moves/${p.playerId}`}
      className={`@container press-soft relative flex w-full gap-x-3 py-3 text-left ${p.sentence ? "items-start" : "items-center"}`}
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
      <span className="min-w-0 grow">
        {/* 큰 글씨(앱 글자 배율)에서 한 줄에 다 들어가지 않으면 '● 종류 · 날짜', 팀 로고 순으로 덩어리째 다음 줄로 내린다 */}
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-heading">{p.nameKo}</span>
          <span className="text-caption tabular-nums">
            <span className="whitespace-nowrap">
              <span aria-hidden className={`mr-1.5 inline-block size-[7px] rounded-full align-middle ${MOVE_DOT[p.kind]}`} />
              <span className="font-semibold">{MOVE_LABEL[p.kind]}</span>
            </span>{" "}
            <span className="whitespace-nowrap text-muted">· {formatMonthDay(p.date)}</span>
          </span>
          {p.toTeamKo && (
            <>
              {/* 로고는 그림이라 화면 낭독기는 이 글자로 읽는다: 'LA 다저스에서 텍사스' */}
              <span className="sr-only">
                , {p.teamKo && `${p.teamKo}에서 `}
                {p.toTeamKo}
              </span>
              <span aria-hidden className="ml-auto inline-flex shrink-0 items-center gap-0.5 self-center">
                {p.team && (
                  // 가장 긴 이름 줄('● 트레이드설 · 12월 27일' + 로고 둘)이 들어가는 폭이 18.5rem이다. 더 좁으면(320px 휴대폰, PC 1024px 세 칸,
                  // 큰 글씨) 거론 팀 로고만 둔다. 문장이 없으면 ›가 이름 줄 옆으로 와 24px 좁아지므로 기준이 19.9rem이다
                  <span className={`inline-flex items-center gap-0.5 ${p.sentence ? "@max-[18.5rem]:hidden" : "@max-[19.9rem]:hidden"}`}>
                    <TeamDisc team={p.team} faded small />
                    <Chevron small />
                  </span>
                )}
                <TeamDisc team={p.toTeam} small />
              </span>
            </>
          )}
        </span>
        {/* 글자를 키우면 한 줄에 몇 글자 안 들어가 두 줄로는 뜻이 끊기므로 다섯 줄까지 보인다(칸 폭이 글자 15개보다 좁을 때).
            PC는 한 줄 세 칸이라 칸이 좁아 두 줄이면 '가능성이 크다고…'에서 끊겼다. 자르지 않고 끝까지 보인다(사용자 2027-01-03) */}
        {p.sentence && (
          <span className="mt-0.5 flex items-center justify-between gap-x-3">
            <span className="min-w-0 text-body max-lg:line-clamp-2 max-lg:@max-[15rem]:line-clamp-5">{p.sentence}</span>
            <Chevron />
          </span>
        )}
      </span>
      {/* ›는 문장 옆에 둔다. 이름 줄이 카드 끝까지 쓰여야 날짜와 로고가 한 줄에 들어간다 */}
      {!p.sentence && <Chevron />}
    </Link>
  );
}
