import Link from "next/link";
import type { ReactNode } from "react";
import { getHome, getPlayers, type PlayerSummary } from "@/lib/api";
import { formatMonthDay } from "@/lib/format";
import { groupMoves, MOVE_DOT, MOVE_LABEL, type MoveGroup, type MovePlayer } from "@/lib/winterMoves";
import ApiErrorNotice from "@/components/ApiErrorNotice";
import Chevron from "@/components/Chevron";
import NotFoundNotice from "@/components/NotFoundNotice";
import PlayerAvatar from "@/components/PlayerAvatar";
import StateNotice from "@/components/StateNotice";
import TeamDisc from "@/components/TeamDisc";

export const MOVES_TITLE = "이번 겨울 이적 소식";

/**
 * 전체 이적 소식(/moves)과 선수 한 명의 이적 소식(/moves/선수). 사용자 12-08 시안 5차, UX-DIRECTION §4 12-08
 * ('긴 목록이나 한 번 더 들어가는 단계는 아래 창 대신 따로 된 페이지').
 * - 휴대폰: /moves는 선수마다 카드 한 장에 묶음 줄('● 트레이드설 · 시애틀' / '12월 8일 · 기사 2건', 거론 팀이 있을 때만 오른쪽에 로고, ›),
 *   기사 제목은 쓰지 않는다. 홈 카드에 나온 소식에는 같은 한 문장을 이름표 아래에 둔다(사용자 2027-01-03). 거론 팀이 없으면 로고도 '?'도 두지 않는다(홈 카드와 같다, 사용자 2027-01-02).
 *   줄을 누르면 /moves/선수?g=묶음: 그 선수의 묶음마다 머리 + 기사 목록, 누른 묶음을 맨 위에 둔다.
 * - PC(lg): 두 주소 모두 왼쪽 목록 + 오른쪽 선수 칸. /moves는 맨 위 선수를 보인다(§3 'PC 옆 칸 처음 한 명').
 * playerId가 없으면 /moves, 있으면 /moves/선수다. 서버의 이적 소식은 홈 응답에만 있어 홈을 받는다(30일, 40줄까지).
 */
export default async function MovesView({ playerId, groupKey }: { playerId: number | null; groupKey: string | null }) {
  const [home, roster] = await Promise.all([getHome(), getPlayers()]);
  if (!home.ok) return <ApiErrorNotice failure={home.failure} level={1} />;
  const info = new Map<number, PlayerSummary>(roster.ok ? roster.data.map((p) => [p.id, p]) : []);
  const players = home.data.moves ? groupMoves(home.data.moves) : [];
  if (players.length === 0) {
    return (
      <StateNotice
        level={1}
        emoji="📰"
        title="이적 소식이 없어요"
        detail="비시즌에 우리 선수 트레이드설·계약 기사가 나오면 여기에 모아요."
      />
    );
  }
  const selected = playerId === null ? players[0] : players.find((p) => p.playerId === playerId);
  if (!selected) return <NotFoundNotice message="이 선수의 이적 소식이 없어요" />;
  const selectedKey = groupKey && selected.groups.some((g) => g.key === groupKey) ? groupKey : selected.groups[0].key;
  const onPlayerPage = playerId !== null;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
      {/* 휴대폰의 선수 페이지에서는 목록을 숨긴다. 그 화면의 h1은 오른쪽 선수 칸 제목이라 여기 제목은 글자만 둔다 */}
      <div className={onPlayerPage ? "hidden lg:block" : undefined}>
        {onPlayerPage ? (
          <p aria-hidden className="px-1 text-display">
            {MOVES_TITLE}
          </p>
        ) : (
          <h1 className="px-1 text-display">{MOVES_TITLE}</h1>
        )}
        <div className="mt-4 space-y-3">
          {players.map((p) => (
            <PlayerCard
              key={p.playerId}
              player={p}
              summary={info.get(p.playerId)}
              selectedKey={p.playerId === selected.playerId ? selectedKey : null}
              onPlayerPage={onPlayerPage}
            />
          ))}
        </div>
      </div>
      {/* 휴대폰의 /moves에서는 선수 칸을 숨긴다(줄을 눌러 선수 페이지로 간다). PC는 제목 줄 높이만큼 내려 카드 위를 맞춘다 */}
      <div className={onPlayerPage ? "lg:mt-[2.875rem]" : "hidden lg:mt-[2.875rem] lg:block"}>
        <PlayerStories player={selected} summary={info.get(selected.playerId)} selectedKey={selectedKey} heading={onPlayerPage ? "h1" : "h2"} />
      </div>
    </div>
  );
}

/** 목록의 선수 카드: 사진 · 이름 · 지금 팀, 아래 묶음 줄. PC에서 고른 줄은 연파랑 + 굵게(글자색 진한 파랑) */
function PlayerCard({
  player: p,
  summary,
  selectedKey,
  onPlayerPage,
}: {
  player: MovePlayer;
  summary: PlayerSummary | undefined;
  selectedKey: string | null;
  onPlayerPage: boolean;
}) {
  return (
    <section aria-labelledby={`moves-${p.playerId}`} className="card overflow-hidden px-4">
      <PlayerHead player={p} summary={summary} className="pb-2 pt-4">
        <h2 id={`moves-${p.playerId}`} className="text-heading">
          {p.nameKo}
        </h2>
      </PlayerHead>
      <ul className="divide-y divide-line pb-1">
        {p.groups.map((g) => {
          const on = g.key === selectedKey;
          return (
            <li key={g.key}>
              <Link
                href={`/moves/${p.playerId}?g=${encodeURIComponent(g.key)}`}
                // 선수 페이지에서만 '지금 화면'이다. /moves의 맨 위 줄은 PC 오른쪽 칸에 보일 뿐 이 화면이 아니다
                aria-current={on && onPlayerPage ? "page" : undefined}
                className={`press-soft -mx-4 flex items-center gap-3 px-4 py-3 ${on ? "lg:bg-accent-soft" : ""}`}
              >
                <span className="min-w-0 flex-1">
                  <GroupLabel group={g} className={`block truncate text-body font-semibold ${on ? "lg:font-bold lg:text-accent-ink" : ""}`} />
                  {g.sentence && <span className="mt-0.5 block text-body">{g.sentence}</span>}
                  <span className="mt-0.5 block text-caption text-muted tabular-nums">
                    {formatMonthDay(g.latest)} · 기사 {g.stories.length}건
                  </span>
                </span>
                {g.toTeam && <TeamDisc team={g.toTeam} />}
                <Chevron />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** 선수 한 명의 이적 소식: 고른 묶음을 맨 위에, 묶음마다 머리(종류 · 날짜 · 건수 · 거론 팀 로고) 아래 기사 제목(우리 기사 페이지로) */
function PlayerStories({
  player: p,
  summary,
  selectedKey,
  heading: Heading,
}: {
  player: MovePlayer;
  summary: PlayerSummary | undefined;
  selectedKey: string;
  heading: "h1" | "h2";
}) {
  const GroupHeading = Heading === "h1" ? "h2" : "h3";
  const groups = [...p.groups.filter((g) => g.key === selectedKey), ...p.groups.filter((g) => g.key !== selectedKey)];
  return (
    <section aria-labelledby="moves-player-title" className="card px-4 pb-1 pt-4 lg:px-5 lg:pt-5">
      <PlayerHead player={p} summary={summary}>
        <Heading id="moves-player-title" className="text-title">
          {p.nameKo} 이적 소식
        </Heading>
      </PlayerHead>
      {groups.map((g) => (
        <section key={g.key} className="mt-3 border-t border-line pt-3">
          <div className="flex items-center gap-3 pb-1">
            <span className="min-w-0 flex-1">
              {/* 묶음 머리는 제목이다: 화면 낭독기가 제목 이동으로 다음 묶음에 건너뛴다(기사가 17건인 묶음도 있다) */}
              <GroupHeading className="block text-heading">
                <GroupLabel group={g} className="" />
              </GroupHeading>
              <span className="block text-caption text-muted tabular-nums">
                {formatMonthDay(g.latest)} · 기사 {g.stories.length}건
              </span>
            </span>
            {g.toTeam && <TeamDisc team={g.toTeam} />}
          </div>
          <ul className="divide-y divide-line">
            {g.stories.map((s) => (
              <li key={s.articleId}>
                <Link href={`/news/${s.articleId}`} className="press-soft block py-3">
                  <span className="block text-body">{s.titleKo ?? s.title}</span>
                  <span className="mt-1 block text-micro text-muted tabular-nums">
                    {s.publisher}
                    {s.alsoBy.length > 0 && ` 외 ${s.alsoBy.length}곳`} · {formatMonthDay(s.date)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

/** 사진 원(44px) + 이름 자리(children) + 아래 흐린 지금 팀 */
function PlayerHead({
  player: p,
  summary,
  className = "",
  children,
}: {
  player: MovePlayer;
  summary: PlayerSummary | undefined;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <PlayerAvatar
        nameKo={p.nameKo}
        photoUrl={summary?.photoUrl ?? null}
        teamAbbr={summary?.teamAbbr ?? null}
        photoTeamAbbr={summary?.photoTeamAbbr}
        size={44}
        decorative
      />
      <div className="min-w-0">
        {children}
        {summary?.teamKo && <p className="text-caption text-muted">{summary.teamKo}</p>}
      </div>
    </div>
  );
}

function labelText(g: MoveGroup): string {
  return [MOVE_LABEL[g.kind], g.toTeamKo].filter(Boolean).join(" · ");
}

/** '● 트레이드설 · 시애틀'(점 색은 종류: 보라 = 이적설, 초록 = 계약, 회색 = 팀 영입) */
function GroupLabel({ group: g, className }: { group: MoveGroup; className: string }) {
  return (
    <span className={className}>
      <span aria-hidden className={`mr-1.5 inline-block size-[7px] rounded-full align-middle ${MOVE_DOT[g.kind]}`} />
      {labelText(g)}
    </span>
  );
}
