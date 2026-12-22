import type { GameLine, HomeResponse, MyPlayer } from "@/lib/api";
import { getMyPlayers, getPlayers, getSameGames, getVideos } from "@/lib/api";
import {
  formatDate,
  formatLineup,
  formatMonthDay,
  formatScore,
  formatSeasonDay,
  formatSummary,
  formatTime,
  kstDayKey,
  teamLabel,
} from "@/lib/format";
import { readMyPlayers } from "@/lib/myPlayers";
import { levelKo, statusBadge } from "@/lib/playerStatus";
import PlayerAvatar from "@/components/PlayerAvatar";
import Section from "@/components/Section";
import RecentGames from "./RecentGames";
import FloorBuzz, { pickFloorBuzz } from "./FloorBuzz";
import MyPlayersLink from "@/components/home/MyPlayersLink";
import StarIcon from "@/components/StarIcon";
import Words from "@/components/Words";
import WeekPair from "./WeekPair";
import { formatWeekLabel, weekHitters, weekPair, weekRange, type WeekHitter, type WeekSame } from "@/lib/week";
import DerbyCard, { findDerbySeries } from "./DerbyCard";
import FormLine from "./FormLine";
import FormSheetRow from "./FormSheetRow";
import InfoTip from "@/components/InfoTip";
import { recentForm } from "@/lib/recentForm";

/**
 * 시즌 중 홈 맨 위: 선수들이 지금 어디서 뛰나를 층으로 묶는다(이슈 #245, 11-16·17 개편 결정).
 * 해외파는 매일 뛰는 곳이 달라(메이저·트리플A·부상 재활) 층으로 나누고, 줄마다 최근 폼 작은 선을 둔다(섹션 제목 '최근 폼', 12-22 1안).
 * 마지막 경기 기록은 줄을 누르면 뜨는 창에 있다(FormSheetRow).
 * 데이터는 '내 선수'와 같은 GET /api/my(명단 전원, 7일)다. 받지 못하면 예전 '최근 경기'를 그대로 보인다.
 */

/** 층. 순서가 화면 순서다 */
type FloorKey = "MLB" | `MINOR_${string}` | "INJURED" | "WAITING" | "FA" | "KBO" | "OVER";

const MINOR_ORDER = ["AAA", "AA", "A+", "A", "ROK"];

interface Floor {
  key: FloorKey;
  title: string;
  /** 왼쪽 점·제목 색 */
  tone: "accent" | "muted" | "danger" | "fa";
  players: MyPlayer[];
}

function floorOf(entry: MyPlayer): { key: FloorKey; title: string; tone: Floor["tone"] } {
  const status = entry.status;
  switch (status?.kind) {
    case undefined:
    case "CALLED_UP":
    case "RETURNED":
      return { key: "MLB", title: "메이저", tone: "accent" };
    case "MINORS":
      return { key: `MINOR_${status.level ?? "?"}`, title: levelKo(status.level), tone: "muted" };
    case "IL":
    case "MINORS_IL":
      return { key: "INJURED", title: "부상·재활", tone: "danger" };
    case "SUSPENDED":
    case "DFA":
      return { key: "WAITING", title: "출장 정지·지명 할당", tone: "danger" };
    case "FA":
      return { key: "FA", title: "FA · 팀 찾는 중", tone: "fa" };
    case "KBO":
      // 국내 리그로 돌아간 선수는 상태 배지처럼 회색 점이다(초록은 부상 해제·계약 뜻, 전수조사 L306).
      // '시즌 끝'처럼 지금 해외에서 뛰지 않는 층이라 제목도 같이 흐리게 둔다
      return { key: "KBO", title: "한국 복귀", tone: "muted" };
    case "SEASON_OVER":
    // 웹이 아직 모르는 새 상태(새 api)도 '시즌 끝'으로 둔다
    default:
      return { key: "OVER", title: "시즌 끝", tone: "muted" };
  }
}

function floorRank(key: FloorKey): number {
  if (key === "MLB") return 0;
  if (key.startsWith("MINOR_")) {
    const i = MINOR_ORDER.indexOf(key.slice("MINOR_".length));
    return 1 + (i < 0 ? MINOR_ORDER.length : i);
  }
  return { INJURED: 10, WAITING: 11, FA: 12, KBO: 13, OVER: 14 }[key as "INJURED" | "WAITING" | "FA" | "KBO" | "OVER"];
}

/** 층으로 묶는다. 층 안은 별 준 선수 먼저, 그다음 명단 순 */
function buildFloors(players: MyPlayer[], mine: readonly number[]): Floor[] {
  const floors = new Map<FloorKey, Floor>();
  for (const entry of players) {
    const { key, title, tone } = floorOf(entry);
    const floor = floors.get(key) ?? { key, title, tone, players: [] };
    floor.players.push(entry);
    floors.set(key, floor);
  }
  const starred = (e: MyPlayer) => (mine.includes(e.player.id) ? 0 : 1);
  return [...floors.values()]
    .map((f) => ({ ...f, players: [...f.players].sort((a, b) => starred(a) - starred(b)) }))
    .sort((a, b) => floorRank(a.key) - floorRank(b.key));
}

/**
 * 오늘(한국 날짜) 한국 선수끼리 같은 경기에서 뛴 짝(맞대결). 없으면 null.
 * 보여 줄 경기는 7일 안의 마지막 경기라, 날짜를 보지 않으면 며칠 전 맞대결도 '오늘 맞대결'로 맨 위에 떴다
 * (전수조사 L291, 11-16 결정 '맞대결은 그날만'). today를 모르면 오늘인지 말할 수 없어 띄우지 않는다
 */
function findDerby(players: MyPlayer[], today: string | null): [GameLine, GameLine] | null {
  if (!today) return null;
  const byGame = new Map<number, GameLine[]>();
  for (const entry of players) {
    const last = shownGame(entry);
    if (!last || !last.played || floorOf(entry).key !== "MLB" || kstDayKey(last.startTimeKst) !== today) continue;
    byGame.set(last.gameId, [...(byGame.get(last.gameId) ?? []), last]);
  }
  for (const lines of byGame.values()) {
    // 다른 팀끼리여야 맞대결이다(같은 팀 동료는 아니다)
    const pair = lines.find((a) => lines.some((b) => b.teamAbbr !== a.teamAbbr));
    if (pair) return [pair, lines.find((b) => b.teamAbbr !== pair.teamAbbr)!];
  }
  return null;
}

/**
 * 보여 줄 경기: 최신 줄이 아직 시작 전(오늘 저녁 경기 등)이면 그 전의 끝난·진행 중 경기를 쓴다.
 * 아침에 홈을 열었을 때 '경기 전'이 어젯밤 결과를 가리지 않게. 끝난 경기가 없으면 최신 줄 그대로
 */
function shownGame(entry: MyPlayer): GameLine | null {
  return entry.games.find((g) => g.gameStatus !== "scheduled" && g.gameStatus !== "postponed") ?? entry.games[0] ?? null;
}


/**
 * 이름 아래 한 줄: 마지막 경기 한 줄 기록(부상이면 재활 경기, FA면 마지막 경기).
 * 새 시즌 경기를 아직 안 뛴 메이저 선수는 지난 시즌 경기 대신 이번 시즌 첫 경기('첫 경기 애틀랜타전')를 두고, 그 아래 흐린 줄(sub)에
 * 날짜·시각을 둔다(이슈 #635, 12-16 시안 B). 개막 직후 지난 시즌 마지막 경기가 이번 시즌 기록처럼 읽혔다
 */
function lineOf(entry: MyPlayer, today: string | null, season: number): { text: string; game: GameLine | null; sub?: string } {
  const status = entry.status;
  const first = entry.firstGame;
  if (first) {
    const day = kstDayKey(first.startTime) === today ? "오늘" : formatDate(first.startTime);
    const time = first.startTimeTbd ? "시각 미정" : formatTime(first.startTime);
    return { text: `첫 경기 ${first.opponentKo ?? first.opponentAbbr ?? ""}전`, game: null, sub: `${day} · ${time}` };
  }
  const game = shownGame(entry);
  if (status?.kind === "IL" || status?.kind === "MINORS_IL") {
    if (entry.basis === "REHAB" && game) return { text: `재활 경기 ${formatSummary(game.summary)}`, game };
    return { text: status.kind === "IL" ? "부상자 명단" : "마이너 부상자 명단", game: null };
  }
  if (status?.kind === "FA" || status?.kind === "SEASON_OVER" || status?.kind === "KBO") {
    return {
      text: status.lastGameDate
        ? `마지막 경기 ${formatSeasonDay(status.lastGameDate, season)} ${levelKo(status.lastGameLevel)}`
        : "경기 없음",
      game: null,
    };
  }
  if (!game) return { text: entry.basis === "NONE" ? "아직 경기 없음" : "최근 경기 없음", game: null };
  return { text: formatSummary(game.summary), game };
}

/**
 * 이름 옆 소속: 메이저는 팀, 마이너는 '다저스 산하'. FA·국내 복귀 선수의 팀은 마지막 MLB 팀이라 '전 애틀랜타'처럼
 * '전'을 붙인다(선수 화면·선수 목록과 같은 teamLabel). 그냥 '애틀랜타'면 아직 그 팀 소속처럼 읽혔다(#289에서 남긴 일).
 * 시즌 끝 선수는 아직 그 팀 소속이라 그대로다
 */
function teamText(entry: MyPlayer): string | null {
  const team = entry.player.teamKo;
  if (entry.status?.kind === "MINORS" && team) return `${team} 산하`;
  return teamLabel(entry.player);
}

/**
 * 오른쪽 작은 글씨: 메이저는 선발·교체·구원, 그 밖은 그 상태로 며칠째인지(전수조사 L308). 'n일째'만 쓰던 때는
 * '출장 정지·지명 할당' 층처럼 두 상태가 섞이면 무엇의 날수인지 알 수 없었다.
 * 상태 이름은 둘레가 말하지 않을 때만 보인다(같은 말 두 번 금지, 리뷰 지적). 두 상태가 섞인 층은 '내 선수' 상태 배지 말
 * ('지명 할당(DFA) 5일째'·재활 경기 중이면 '부상자 명단 12일째'), 층 제목이 곧 상태인 층(트리플A 등 마이너·'FA · 팀 찾는 중')과
 * 이름 아래 줄이 이미 '부상자 명단'인 줄은 날수만('12일째'). 층 제목이 말해서 뺀 이름은 낭독에만 붙인다(srPrefix):
 * 링크로 훑는 화면 낭독기는 층 제목을 듣지 못한다.
 * 날수를 모르면 비운다. 마이너 부상자 명단은 오른 날을 믿기 어려워(배지에도 날수가 없다), 국내 복귀·시즌 끝은
 * 이름 아래 '마지막 경기' 줄이 말해서 비운다
 */
function sideText(entry: MyPlayer, game: GameLine | null): { text: string; srPrefix: string | null } | null {
  const status = entry.status;
  if (!status || status.kind === "CALLED_UP" || status.kind === "RETURNED") {
    const lineup = game && game.played ? (formatLineup(game) ?? (game.role === "PITCHER" ? "등판" : null)) : null;
    return lineup ? { text: lineup, srPrefix: null } : null;
  }
  if (status.days == null) return null;
  const days = `${status.days}일째`;
  switch (status.kind) {
    case "MINORS":
      // 층 제목이 단계 이름('트리플A')이다
      return { text: days, srPrefix: levelKo(status.level) };
    case "FA":
      return { text: days, srPrefix: "FA" };
    case "IL":
      // 재활 경기가 없으면 이름 아래 줄이 '부상자 명단'이다(lineOf). 재활 경기 줄이면 이름을 붙인다('부상·재활' 층에는
      // 마이너 부상자 명단도 섞인다)
      return { text: game ? (statusBadge(status)?.text ?? days) : days, srPrefix: null };
    case "SUSPENDED":
    case "DFA":
      return { text: statusBadge(status)?.text ?? days, srPrefix: null };
    case "MINORS_IL":
    case "KBO":
    case "SEASON_OVER":
    // 웹이 아직 모르는 새 상태(새 api)도 오른쪽 글자를 두지 않는다
    default:
      return null;
  }
}

/**
 * 이름 아래 한 줄(7일 안): 메이저로 올라옴은 '콜업 N일째' 배지와 같은 진한 파랑, 부상 복귀는 복귀 초록(DESIGN.md 신호색).
 * 예전에는 둘 다 초록이었다(초록은 부상 해제·계약 뜻, 전수조사 L306).
 * 날짜(since)는 이동 기록의 미국 날짜라 '(미국)'을 붙인다(formatUsDate와 같은 규칙, 사용자 11-17 '추천대로'). 시각이 없어
 * 한국 날짜로 바꿀 근거가 없고, 바로 위 경기 한 줄의 날짜('어제'·'7월 8일')는 한국 날짜라 붙이지 않으면 미국 저녁 경기와
 * 하루 어긋나 보였다(리뷰 지적)
 */
function moveText(entry: MyPlayer): { text: string; color: string } | null {
  const status = entry.status;
  if (!status?.since) return null;
  const day = `${formatMonthDay(status.since)}(미국)`;
  if (status.kind === "CALLED_UP") return { text: `↑\u00a0${day} 메이저로 올라옴`, color: "text-accent-ink" };
  if (status.kind === "RETURNED") return { text: `↑\u00a0${day} 부상에서 돌아옴`, color: "text-success-fg" };
  return null;
}

/*
 * 층 점과 제목 색(전수조사 L306). 층의 뜻은 점이 맡는다: 메이저 채운 파랑, 마이너·한국 복귀·시즌 끝 회색, 위기 빨강, FA 보라.
 * 제목은 파랗게 칠하지 않는다(DESIGN.md One Blue Rule): 메이저도 본문 글자이고, 지금 해외에서 안 뛰는 층은 흐린 글자다
 */
const DOT: Record<Floor["tone"], string> = {
  accent: "bg-accent",
  muted: "bg-muted",
  danger: "bg-danger-fg",
  fa: "bg-fa-fg",
};
// 위기 층('부상·재활'·'출장 정지·지명 할당')은 빨간 점 + 본문 글자다. 빨간 글자는 '좋은 활약' 주황과 거의 같은 색이라
// 빨강은 점에만 쓴다(DESIGN.md 위기 빨강, 사용자 11-17 '추천대로')
const TITLE: Record<Floor["tone"], string> = {
  accent: "text-foreground",
  muted: "text-muted",
  danger: "text-foreground",
  fa: "text-fa-fg",
};

/** 최근 폼 선 풀이(첫 층 머리 ⓘ). 지표 이름은 여기에만 둔다 */
const FORM_INFO = [
  "선은 타자 최근 20경기, 투수 최근 10등판입니다. 점마다 그 경기까지 10경기를 리그 평균과 비교한 값이고(타자 wRC+, 투수 ERA+), 마이너는 그 단계 평균과 비교합니다.",
  "점선이 리그 평균입니다. 선이 평균 위면 파랑, 아래면 회색입니다.",
  "줄을 누르면 마지막 경기 기록과 큰 선이 나옵니다. 큰 선을 문지르면 그날까지 10경기 기록으로 바뀝니다.",
  "최근 10경기 25타석(투수는 8이닝)이 안 되면 선을 옅게 그립니다.",
]

/**
 * 층에 쓰는 선수 목록(/api/players)을 홈이 /api/home을 기다리는 동안 미리 받기 시작한다(전수조사 L309, Next 문서 'Preloading data').
 * 층은 홈 응답 → 선수 목록 → /api/my 차례라, 선수 목록이 늦게 시작하면 그만큼 늦었다. getPlayers는 React cache라
 * 층(과 비시즌 성적표)이 같은 요청을 다시 쓴다. /api/my는 선수 번호가 있어야 해서 차례가 남는다
 */
export function preloadFloors() {
  void getPlayers();
  void getVideos();
}

/** 층을 그릴 차례가 됐는데 영상 목록이 아직이면 이만큼만 더 기다리고 ▶ 없이 그린다 */
const CLIP_WAIT_MS = 300;

interface Props {
  recent: HomeResponse["recent"];
  asOf: string;
}

export default async function SeasonFloors({ recent, asOf }: Props) {
  const [playersResult, mine] = await Promise.all([getPlayers(), readMyPlayers()]);
  // 명단 전원. api가 한 번에 20명까지라 getMyPlayers가 나눠 부른다(전수조사 L426, 예전에는 20명에서 잘라 21번째부터 말없이 빠졌다)
  const ids = playersResult.ok ? playersResult.data.map((p) => p.id) : [];
  const myResult = ids.length > 0 ? await getMyPlayers(ids, 7) : null;
  if (!myResult || !myResult.ok || myResult.data.players.length === 0) {
    return <RecentGames recent={recent} asOf={asOf} />;
  }
  const players = myResult.data.players;
  const floors = buildFloors(players, mine);
  // 입구의 '내 선수 n명'은 /my 머리말과 같은 기준: 쿠키에 남은 없는 선수 id는 뺀다(리뷰 지적, 이슈 #262)
  const myCount = playersResult.ok ? mine.filter((id) => playersResult.data.some((p) => p.id === id)).length : mine.length;
  // '오늘'의 기준일: 지금 시각(new Date)이 아니라 경기 목록을 만든 응답 시각의 한국 날짜다. 캐시된 화면에서도 날짜 말이 목록과 맞는다
  const today = kstDayKey(myResult.data.generatedAt);
  // 지금 시즌. 이 시즌이 아닌 날짜(지난 시즌 마지막 경기)에는 연도를 붙인다
  const season = myResult.data.season;
  const derby = findDerby(players, today);
  const derbySeries = derby ? await findDerbySeries(derby) : null;
  const buzzItems = pickFloorBuzz(players, myResult.data.buzz, mine, myResult.data.generatedAt);
  // 이번 주(한국 날짜 월~일) 10타석 이상 친 타자가 둘 이상일 때만 층 아래에 '이번 주 두 선수' 카드를 둔다(11-22 시안 3B)
  const week = today ? weekHitters(players, today, mine) : [];
  const weekSames = today && week.length >= 2 ? await findWeekSames(week, today) : [];
  const weekDays = today ? weekRange(today) : null;
  // 영상이 있는 '선수-경기' 짝(이슈 #563). 같은 경기에 두 선수가 나오면 선수마다 따로 온다.
  // 영상 목록은 ▶을 달지 정하는 데만 쓰므로 층을 붙잡지 않는다: 미리 받기(preloadFloors)로 이미 받기 시작했고, 여기까지 와서도
  // 잠깐(CLIP_WAIT_MS) 안에 오지 않으면 ▶ 없이 그린다. 홈 맨 위는 5초 확인 자리라 ▶ 하나 때문에 늦어지면 안 된다
  const videosResult = await Promise.race([getVideos(), new Promise<null>((resolve) => setTimeout(() => resolve(null), CLIP_WAIT_MS))]);
  const clips = new Set(videosResult?.ok ? videosResult.data.videos.map((v) => clipKey(v.game.playerId, v.game.gameId)) : []);
  const clipOf = (entry: MyPlayer): number | null => {
    const game = lineOf(entry, today, season).game;
    return game && game.played && clips.has(clipKey(entry.player.id, game.gameId)) ? game.gameId : null;
  };

  return (
    <>
      <Section
        id="floors-title"
        title="최근 폼"
        aside={asOf}
        info={<InfoTip title="최근 폼" lines={FORM_INFO} />}
      >
        {/* '내 선수'(/my)로 가는 입구(이슈 #262). 내 선수는 층마다 먼저 놓이고 사진 파란 고리와 이름 끝 ★로 보인다 */}
        <div className="-mt-1 mb-2 flex justify-end px-1">
          <MyPlayersLink count={myCount} />
        </div>
        {/* 그날 화제 문구를 모은 카드. 화제가 없으면 카드 자체가 없다(11-21 B안) */}
        {buzzItems.length > 0 && <FloorBuzz items={buzzItems} />}
        {derby && <DerbyCard pair={derby} series={derbySeries} />}
        {/* 층 순서가 곧 순위라 PC에서도 층은 위에서 아래로 한 줄씩 두고 세로선으로 잇는다. 층 안 선수만 PC에서 두 칸으로
            나눠 한 줄이 화면 끝까지 늘어나지 않게 한다(사용자 11-17 '추천대로', 전수조사 L307). 예전처럼 층을 두 칸에 흘리면
            2위 층(트리플A)이 1위(메이저) 옆, 3위 층이 다음 줄 왼쪽에 놓였다 */}
        <div className="space-y-3">
          {floors.map((floor, index) => (
            // 층은 이름 붙은 영역(section)으로 두지 않는다: 층 수만큼 랜드마크가 늘어 '지금 어디서 뛰나' 하나만 남긴다(전수조사 L304).
            // 층 이름과 사람 수는 제목 하나에 넣어, 제목으로 훑으면 '메이저 3명'으로 읽힌다
            <div key={floor.key} className="relative pl-6">
              {/* 층을 잇는 세로선과 층 점 */}
              {index < floors.length - 1 && (
                <span aria-hidden className="absolute top-2.5 bottom-[-0.75rem] left-[0.4375rem] w-0.5 bg-line" />
              )}
              <span
                aria-hidden
                className={`absolute top-1 left-0 size-4 rounded-full border-4 border-background ${DOT[floor.tone]}`}
              />
              <h3 className="mb-1.5 flex items-baseline gap-x-2 px-0.5 text-label">
                <span className={TITLE[floor.tone]}>{floor.title}</span>{" "}
                <span className="text-caption text-muted tabular-nums">{floor.players.length}명</span>
              </h3>
              {/* PC 두 칸: 휴대폰의 줄 사이 선(divide-y)을 끄고, 줄마다 둘째 줄부터 위 선·왼쪽 칸에 세로 선을 긋는다(FloorRow) */}
              <ul className="card divide-y divide-line overflow-hidden lg:grid lg:grid-cols-2 lg:divide-y-0">
                {floor.players.map((entry) => (
                  <FloorRow
                    key={entry.player.id}
                    entry={entry}
                    starred={mine.includes(entry.player.id)}
                    today={today}
                    season={season}
                    clipGame={clipOf(entry)}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>
      {weekDays && week.length >= 2 && (
        <WeekPair label={formatWeekLabel(weekDays.from, weekDays.to)} hitters={week} sames={weekSames} />
      )}
    </>
  );
}

/**
 * 이번 주 카드의 타자들이 이번 주 같은 경기에 나온 짝(앞 선수 기준). 창 맨 아래 '같은 경기 n번 · 팀 전적 ›' 줄에 쓴다.
 * 선수마다 시즌 같은 경기 묶음을 받아(마지막 선수는 앞 선수들 묶음에 다 나온다) 이번 주 경기만 남긴다. 못 받으면 그 짝은 줄이 없다
 */
async function findWeekSames(hitters: WeekHitter[], today: string): Promise<WeekSame[]> {
  const results = await Promise.all(hitters.slice(0, -1).map((h) => getSameGames(h.playerId)));
  const sames: WeekSame[] = [];
  results.forEach((result, i) => {
    if (!result.ok) return;
    for (const b of hitters.slice(i + 1)) {
      const season = result.data.pairs.find((p) => p.other.playerId === b.playerId);
      const pair = season ? weekPair(season, today) : null;
      if (pair) sames.push({ aId: hitters[i].playerId, bId: b.playerId, pair });
    }
  });
  return sames;
}

function clipKey(playerId: number, gameId: number): string {
  return `${playerId}-${gameId}`;
}

/**
 * 선수 줄 하나(UX-DIRECTION §4 12-22 1안): 사진 · 이름 · 최근 폼 작은 선. 줄에 글(어제 성적·점수·▶)을 두지 않고, 누르면 창에서 본다
 * (사용자 12-22 "그래프가 있는 곳은 그래프만 들어가야지", "클릭해서 보이게"). 폼 값이 없는 줄(부상자 명단·FA·첫 경기 전·10경기 안 됨)은
 * 선 자리에 지금 상태 말 하나만 둔다. 소속·선발/교체·n일째·콜업/복귀·마지막 경기·영상·선수 페이지는 창으로 옮겼다.
 * clipGame: 마지막 경기 영상이 있으면 그 경기 번호(창의 '마지막 경기 영상' 버튼)
 */
function FloorRow({
  entry,
  starred,
  today,
  season,
  clipGame,
}: {
  entry: MyPlayer;
  starred: boolean;
  today: string | null;
  season: number;
  clipGame: number | null;
}) {
  const { text, game, sub } = lineOf(entry, today, season);
  const view = recentForm(entry);
  const side = sideText(entry, game);
  const move = moveText(entry);
  const pitcher = entry.player.role === "PITCHER";
  const status = entry.status?.kind;
  // 선 자리에 둘 상태 말: 경기가 없거나 경기 대신 상태가 이야기인 줄은 lineOf 말, 경기는 있는데 아직 10경기가 안 되면 '경기 적음'
  const slotText = view
    ? null
    : (status === "SUSPENDED" || status === "DFA") && entry.status
      ? (statusBadge(entry.status)?.text ?? text)
      : entry.basis === "REHAB" && game
        ? "재활 경기 중"
        : game && !entry.firstGame
        ? pitcher
          ? "등판 적음"
          : "경기 적음"
        : text;
  // 창의 마지막 경기: '9월 21일 LA 다저스전 1 - 3 패' + 한 줄 기록. 경기가 없으면 상태 말(과 첫 경기 날짜·시각)
  const day = game ? kstDayKey(game.startTimeKst) : null;
  const score = game ? formatScore(game) : null;
  const result = game?.played && game.result ? { W: "승", L: "패", T: "무" }[game.result] : null;
  const lastGame = game
    ? {
        head: [
          day && formatSeasonDay(day, season),
          game.seasonType === "POSTSEASON" && "포스트시즌",
          // 이름이 없으면 api 정리 단계가 빈 글자로 바꿔 두어 ||로 약어를 쓴다
          `${game.opponentKo || game.opponentAbbr || ""}전`,
          score,
          result,
        ]
          .filter(Boolean)
          .join(" "),
        summary: text,
      }
    : { head: text, summary: sub ?? "" };
  // 창에는 층 제목이 없어 날수 앞에 상태 이름을 늘 붙인다('트리플A 38일째'·'FA 12일째')
  const notes = [
    side && (side.srPrefix ? `${side.srPrefix} ${side.text}` : side.text),
    move?.text,
  ].filter((n): n is string => Boolean(n));
  return (
    // PC 두 칸(lg): 셋째 칸부터 위 선, 오른쪽 이웃이 있는 왼쪽 칸에 세로 선. 같은 줄 두 칸은 높이가 같아지고 줄이 칸을 채운다
    <li className="@container relative lg:border-line lg:nth-[n+3]:border-t lg:odd:not-last:border-r">
      <FormSheetRow
        playerId={entry.player.id}
        nameKo={entry.player.nameKo}
        team={teamText(entry)}
        notes={notes}
        view={view}
        lastGame={lastGame}
        clipHref={clipGame != null ? `/videos?player=${entry.player.id}&game=${clipGame}` : null}
        ariaLabel={[...new Set([`${entry.player.nameKo}${starred ? " (내 선수)" : ""}`, view ? view.spoken : slotText, ...notes])]
          .filter(Boolean)
          .join(", ")}
        // 큰 글씨로 줄이 18rem보다 좁아지면 선을 이름 아래 줄로 내려 줄 폭 전체를 쓴다(rem 조건이라 글자 배율을 따라간다, #269와 같은 방식)
        className="press-soft flex min-h-16 w-full flex-wrap items-center gap-x-3 gap-y-1.5 px-3.5 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent lg:h-full"
        label={
          <>
            <span className={`shrink-0 rounded-full ${starred ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : ""}`}>
              <PlayerAvatar
                nameKo={entry.player.nameKo}
                photoUrl={entry.player.photoUrl}
                teamAbbr={entry.player.teamAbbr}
                photoTeamAbbr={entry.player.photoTeamAbbr}
                size={44}
              />
            </span>
            {/* 이름 칸은 글자 크기를 따라 넓어지는 고정 폭이라 줄마다 선이 같은 자리에서 시작한다 */}
            <span className="flex w-[4.75em] min-w-0 shrink-0 items-center gap-1 text-heading @max-[18rem]:w-auto @max-[18rem]:flex-1">
              <span className="truncate">{entry.player.nameKo}</span>
              {/* 내 선수: 사진의 파란 고리에 더해 이름 끝에 작은 ★. 낭독은 버튼 이름의 '(내 선수)' */}
              {starred && <StarIcon filled className="size-3.5 shrink-0 text-accent-ink" />}
            </span>
            {view ? (
              <span className="relative h-10 min-w-[5rem] flex-1 @max-[18rem]:basis-full">
                <FormLine uid={`form-${entry.player.id}`} values={view.values} few={view.few} />
              </span>
            ) : (
              <span className="min-w-0 flex-1 text-meta text-muted @max-[18rem]:basis-full">
                <Words text={slotText ?? ""} />
              </span>
            )}
          </>
        }
      />
    </li>
  );
}
