"use client"; // 줄이나 '모두'를 누르면 아래 창을 열고 닫는 상태와 주소 기록이 있어서 클라이언트 컴포넌트다.

import Link from "next/link";
import { useRef } from "react";
import type { WinterMoveLatest, WinterMoves, WinterMoveStory } from "@/lib/api";
import { formatMonthDay } from "@/lib/format";
import { teamLogoUrl } from "@/lib/teams";
import { useHistorySheet } from "@/lib/useHistorySheet";
import { useImageFailed } from "@/lib/useImageFailed";
import { MOVE_DOT, MOVE_LABEL } from "@/lib/winterMoves";
import BottomSheet from "@/components/BottomSheet";
import Chevron from "@/components/Chevron";
import PlayerAvatar from "@/components/PlayerAvatar";
import Section from "@/components/Section";
import Words from "@/components/Words";

/** 카드에 두는 줄 수. 더 많으면 '모두 ›' 창에서 본다 */
const SHOWN = 3;

/**
 * 비시즌 홈 맨 위 '이번 겨울 이적 소식'(사용자 12-06 시안 R1, UX-DIRECTION §4 12-06). 포스팅 카드 자리에 둔다.
 * 줄마다 사진 · 이름, 그 아래 '● 트레이드설 · 12월 6일'(점 + 글자, 보라 = 이적설·초록 = 계약), 오른쪽에
 * [흐린 지금 팀 로고] › [거론 팀 로고]를 같은 원 칸에 둔다(거론 팀이 없으면 '?'). 뜻은 점과 글자가 맡고, 화살표 색·점선은 쓰지 않는다.
 * 떠나는 팀은 흑백으로 흐리게 해서 한 줄의 팀 색은 사진 원과 거론 팀 로고 둘이다.
 * 서버가 최근 14일 안 소식이 있는 선수만 주므로 0명이면 카드를 두지 않는다. 세 줄까지 두고, 줄이나 '모두 ›'를 누르면
 * '전체 이적 소식' 창(640px 이상은 가운데 창)이 열린다. PC(lg)는 세 줄을 한 줄 세 칸으로 둔다.
 */
export default function WinterMovesCard({ moves }: { moves: WinterMoves }) {
  // 창을 닫으면 연 버튼(누른 줄이나 '모두')으로 포커스를 돌려준다
  const triggerRef = useRef<HTMLElement | null>(null);
  const { open, openSheet, close } = useHistorySheet("korleaguerMovesSheet", triggerRef);
  if (moves.players.length === 0) return null;
  const openFrom = (el: HTMLElement) => {
    triggerRef.current = el;
    openSheet();
  };
  return (
    <Section
      id="winter-moves-title"
      title="이번 겨울 이적 소식"
      aside={
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={(e) => openFrom(e.currentTarget)}
          className="press tap-target inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap text-label text-accent-ink hover:underline"
        >
          모두
          <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 3 5 5-5 5" />
          </svg>
        </button>
      }
    >
      <ul className="card divide-y divide-line px-4 lg:grid lg:grid-cols-3 lg:gap-x-6 lg:divide-y-0 lg:px-5">
        {moves.players.slice(0, SHOWN).map((p, i) => (
          <li key={p.playerId} className={i > 0 ? "lg:border-l lg:border-line lg:pl-6" : undefined}>
            <MoveLine player={p} first={i === 0} onOpen={openFrom} />
          </li>
        ))}
      </ul>
      {open && (
        <BottomSheet title="전체 이적 소식" onClose={close}>
          <StoryList stories={moves.stories} />
        </BottomSheet>
      )}
    </Section>
  );
}

/** 카드 한 줄: 사진 · 이름 / '● 종류 · 날짜' | [지금 팀] › [거론 팀] */
function MoveLine({ player: p, first, onOpen }: { player: WinterMoveLatest; first: boolean; onOpen: (el: HTMLElement) => void }) {
  const date = formatMonthDay(p.date);
  // 로고는 그림이라 화면 낭독기는 이 글자로 읽는다: '김혜성, 트레이드설, 12월 6일, LA 다저스에서 텍사스'
  const route = p.toTeamKo
    ? `${p.teamKo ? `${p.teamKo}에서 ` : ""}${p.toTeamKo}`
    : `${p.teamKo ? `${p.teamKo}, ` : ""}거론된 팀 없음`;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(e) => onOpen(e.currentTarget)}
      className="@container press-soft flex w-full cursor-pointer items-center gap-3 py-3 text-left"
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
    </button>
  );
}

/**
 * 로고 원 칸(36px). 밝은 모드는 surface-2, 다크 모드는 흰 칸(어두운 팀 로고가 묻히지 않게, DESIGN 팀 로고 규칙).
 * faded는 떠나는 팀: 흑백으로 흐리게(다크 모드는 흰 칸째 흐리게). 팀이 없으면 '?'(다크 모드는 어두운 칸에 흐린 글자)
 */
function TeamDisc({ team, faded = false }: { team: string | null; faded?: boolean }) {
  const logo = teamLogoUrl(team);
  const { failed, ref, onError } = useImageFailed(logo);
  if (!logo || failed) {
    // 떠나는 팀을 모르면 빈 칸, 가는 팀이 없으면 '?'
    return (
      <span className="inline-flex size-9 items-center justify-center rounded-full bg-surface-2 text-label text-muted">
        {faded ? "" : "?"}
      </span>
    );
  }
  return (
    <span className={`inline-flex size-9 items-center justify-center rounded-full bg-surface-2 p-1.5 dark:bg-white ${faded ? "dark:opacity-55" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 우리 서버를 거치지 않고 브라우저가 직접 받는다(TeamMark와 같다) */}
      <img
        ref={ref}
        src={logo}
        alt=""
        width={24}
        height={24}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={onError}
        className={`size-full object-contain ${faded ? "opacity-40 grayscale" : ""}`}
      />
    </span>
  );
}

/** 창: 소식 한 줄마다 날짜 | '● 선수 · 종류 · 거론 팀' / 기사 제목(우리 기사 페이지로) / 언론사 */
function StoryList({ stories }: { stories: WinterMoveStory[] }) {
  return (
    <ul className="divide-y divide-line pb-4">
      {stories.map((s) => (
        <li key={s.articleId}>
          <Link href={`/news/${s.articleId}`} className="press-soft grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 py-3">
            <span className="text-caption text-muted tabular-nums">{formatMonthDay(s.date)}</span>
            <span className="min-w-0">
              <span className="block text-caption">
                <span aria-hidden className={`mr-1.5 inline-block size-[7px] rounded-full align-middle ${MOVE_DOT[s.kind]}`} />
                <Words text={[s.nameKo, MOVE_LABEL[s.kind], s.toTeamKo].filter(Boolean).join(" · ")} />
              </span>
              <span className="mt-1 block text-body">{s.titleKo ?? s.title}</span>
              <span className="mt-1 block text-micro text-muted">
                {s.publisher}
                {s.alsoBy.length > 0 && ` 외 ${s.alsoBy.length}곳`}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
