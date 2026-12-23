import type { Metadata } from "next";
import { Suspense } from "react";
import { getCompare, getHome, getPlayer, getRecords, getSameGames, getVideos } from "@/lib/api";
import { isHitterSaber } from "@/lib/saber";
import { pickDefaultOpponent } from "@/lib/compare";
import { formatAsOf } from "@/lib/format";
import { parseId } from "@/lib/ids";
import { canonicalMeta, playerShareImage, shareMeta } from "@/lib/share";
import { pickRankRows } from "@/lib/koreanRank";
import { readMyPlayers } from "@/lib/myPlayers";
import ApiErrorNotice from "@/components/ApiErrorNotice";
import DataBanners from "@/components/DataBanners";
import { PlayerPickerSkeleton, PlayerSkeleton } from "@/components/PageSkeleton";
import NotFoundNotice from "@/components/NotFoundNotice";
import InfoTip from "@/components/InfoTip";
import CompareEntry from "@/components/compare/CompareEntry";
import SameGames from "@/components/compare/SameGames";
import CareerSeasons, { seasonsRange } from "@/components/player/CareerSeasons";
import GameLog from "@/components/player/GameLog";
import JumpNav, { type JumpTarget } from "@/components/player/JumpNav";
import PlayerTeam from "@/components/player/PlayerTeam";
import KoreanRecords from "@/components/player/KoreanRecords";
import LeaguePosition, { positionSummary } from "@/components/player/LeaguePosition";
import PlayerHeader from "@/components/player/PlayerHeader";
import PlayerMoveCard from "@/components/player/PlayerMoveCard";
import PlayerNews from "@/components/player/PlayerNews";
import PlayerPicker from "@/components/player/PlayerPicker";
import PlayerVideos from "@/components/player/PlayerVideos";
import RosterMoves from "@/components/player/RosterMoves";
import SeasonSummary from "@/components/player/SeasonSummary";
import SheetRow from "@/components/player/SheetRow";
import WrcTrend from "@/components/player/WrcTrend";
import Section from "@/components/Section";
import { buildWrcTrend } from "@/lib/wrcTrend";
import PageSuspense from "@/components/PageSuspense";

type Props = PageProps<"/players/[id]">;

/**
 * 선수 정보가 온 뒤에도 영상 목록·이적 소식(홈 응답)이 아직이면 이만큼만 더 기다리고 그 칸 없이 그린다. 둘 다 선수 정보와 함께
 * 받기 시작하고 30초 캐시라 보통은 이미 와 있다(홈 층 ▶과 같은 값, SeasonFloors)
 */
const EXTRA_WAIT_MS = 300;

function within<T>(promise: Promise<T>): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), EXTRA_WAIT_MS))]);
}

/** 주소의 ?game=(경기 상세 창을 여는 경기 번호)이 1~10자리 숫자가 아니면 null. 숫자 검사는 GameCalendar와 같다 */
function parseGame(game: string | string[] | undefined): string | null {
  // 경기 창(GameCalendar)이 숫자로 읽는 것과 같은 값으로(?game=007 → 7)
  return typeof game === "string" && /^\d{1,10}$/.test(game) ? String(Number(game)) : null;
}

// <title>: "이정후 2026 기록 · KOR Leaguer" (뒷부분은 layout의 template이 붙인다)
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const id = parseId((await params).id);
  const result = id == null ? null : await getPlayer(id);
  if (!result?.ok) {
    // 없는 선수는 검색에 걸리지 않게 noindex
    const missing = result == null || result.failure === "notFound";
    return missing
      ? { title: "선수를 찾을 수 없어요", robots: { index: false, follow: false } }
      : { title: "선수 기록" };
  }

  const { player, season } = result.data;
  const title = `${player.nameKo} ${season} 기록`;
  const description = `${player.nameKo}${player.nameEn ? `(${player.nameEn})` : ""} ${season} 시즌 성적과 경기 기록`;
  // 공유 카드 그림은 og/[v]/route.tsx(사진·핵심 기록). 주소에 배포 커밋이 들어가 카톡이 옛 그림을 쓰지 않는다.
  // 그림의 대체 글은 그림과 같은 데이터로 그림 속 글(팀·포지션·기록)을 적는다
  // 공유 주소(og:url)에는 경기 상세 창 주소(?game=경기번호)를 남긴다. '/players/{id}'로 정하면 경기 창 링크가 창 없는
  // 선수 화면으로 열린다(og:url을 따르는 페이스북 등). 화면을 바꾸지 않는 다른 ?값(utm 등)은 넣지 않는다
  const game = parseGame((await searchParams).game);
  const path = game ? `/players/${player.id}?game=${game}` : `/players/${player.id}`;
  return {
    title,
    description,
    ...canonicalMeta(path, game),
    ...shareMeta(title, description, path, playerShareImage(result.data)),
  };
}

export default function PlayerPage({ params }: Props) {
  return (
    <div className="space-y-3">
      {/* 맨 위 선수 알약 줄(선수 탭이 이 화면을 바로 연다, 사용자 12-13 C안). 본문을 기다리지 않고 따로 그린다 */}
      <Suspense fallback={<PlayerPickerSkeleton />}>
        <PlayerPicker params={params} />
      </Suspense>
      <PageSuspense fallback={<PlayerSkeleton />}>
        <PlayerContent params={params} />
      </PageSuspense>
    </div>
  );
}

/** '한국인 통산 기록' 칸. 기록을 못 받았으면 줄 없이 '역대 기록' 줄만 둔다 */
async function PlayerKoreanRecords({ playerId }: { playerId: number }) {
  const records = await getRecords();
  return <KoreanRecords rows={records.ok ? pickRankRows(records.data.next, playerId) : []} />;
}

/**
 * '○○○과 비교 ›' 줄(두 선수 비교 창)과 '같은 경기에 나온 선수' 칸. 둘 다 못 받았거나(옛 api 포함) 재료가 없으면 그 조각이 없다:
 * 비교 줄은 투수·메이저 타석 없는 선수·견줄 타자가 없을 때, 같은 경기 칸은 짝이 없을 때. 같은 경기 묶음은 비교 창 맨 아래 줄도 쓴다
 */
async function PlayerCompare({ playerId, nameKo, mine }: { playerId: number; nameKo: string; mine: number[] }) {
  const [compare, same] = await Promise.all([getCompare(playerId), getSameGames(playerId)]);
  const pairs = same.ok ? same.data.pairs : [];
  const me = compare.ok ? compare.data.me : null;
  const others = compare.ok ? compare.data.others : [];
  const first = me ? pickDefaultOpponent(others, mine) : null;
  return (
    <>
      {compare.ok && me && first && (
        <CompareEntry me={me} others={others} initialId={first.player.id} pairs={pairs} season={compare.data.season} />
      )}
      {same.ok && <SameGames season={same.data.season} nameKo={nameKo} pairs={pairs} />}
    </>
  );
}

// 없는 선수는 notFound() 대신 안내를 직접 그린다.
// (Suspense 안에서 notFound()를 부르면 서버 HTML에는 안내가 없고 브라우저 JS가 나중에 그린다.)
// 주소를 바로 열면 src/proxy.ts가 먼저 확인해 HTTP 404(공통 404 화면)를 준다. 이 안내는 앱 안 이동(RSC 요청)과
// proxy가 확인을 건너뛴 때(api 오류·1초 넘김과 그 뒤 10초)에 보인다.
async function PlayerContent({ params }: Pick<Props, "params">) {
  const id = parseId((await params).id);
  if (id == null) return <NotFoundNotice message="찾는 선수가 없어요" />;

  // 영상·이적 소식은 보조 칸이라 선수 정보와 함께 받기 시작만 하고, 아래에서 잠깐만 기다린다(within)
  const videosAhead = getVideos();
  const homeAhead = getHome();
  const [result, myIds] = await Promise.all([getPlayer(id), readMyPlayers()]);
  if (!result.ok) {
    if (result.failure === "notFound") return <NotFoundNotice message="찾는 선수가 없어요" />;
    // 선수 이름(h1)을 그리지 못했으니 안내 제목이 이 화면의 h1이다
    return <ApiErrorNotice failure={result.failure} level={1} />;
  }

  const {
    dataMode,
    statsAvailable,
    season,
    generatedAt,
    player,
    hitting,
    pitching,
    minorHitting,
    minorPitching,
    games,
    moves,
    saber,
    seasons,
    news,
    minorGames,
  } = result.data;
  // 소속 팀 칸(이슈 #616): 옛 api 응답에는 없다
  const team = result.data.team ?? null;
  // 타격 흐름(누적 wRC+)은 타자만. 마지막 점을 MLB 공식 시즌 wRC+에 맞추고 정규시즌 경기만 쌓는다(경기 종류가 없는 옛 api면 정규시즌 경기 수로 어림)
  const trend =
    saber && isHitterSaber(saber) && saber.wrcPlus != null ? buildWrcTrend(games, saber.wrcPlus, hitting?.games ?? null) : null;
  const [videosResult, homeResult] = await Promise.all([within(videosAhead), within(homeAhead)]);
  const videos = videosResult?.ok ? videosResult.data.videos.filter((v) => v.game.playerId === player.id) : [];
  // 이번 겨울 이적 소식: 홈 카드와 같은 재료라 비시즌에만 있고, 최근 14일 안 소식이 있는 선수만 줄이 있다(서버 규칙)
  const winter = homeResult?.ok ? homeResult.data.moves : null;
  const move = winter?.players.find((p) => p.playerId === player.id) ?? null;
  const position = saber ? positionSummary(saber) : null;
  // 바로 가기 탭(휴대폰·태블릿): 있는 칸만, 휴대폰에서 쌓이는 순서대로. id는 각 칸 제목(h2).
  // 매일 바뀌는 흐름·기사·영상을 숫자보다 먼저 둔다(사용자 12-13 시안 '추천대로', 이슈 #564). 'MLB 타자 중에서'·'시즌별 기록'은 한 줄이라 뺀다
  const jumps: JumpTarget[] = [
    ...(trend ? [{ id: "trend-title", label: "폼" }] : []),
    ...(news.length > 0 ? [{ id: "news-title", label: "기사" }] : []),
    ...(videos.length > 0 ? [{ id: "videos-title", label: "영상" }] : []),
    ...(team ? [{ id: "team-title", label: "팀" }] : []),
    { id: "season-title", label: "성적" },
    { id: "games-title", label: "경기" },
    ...(moves ? [{ id: "moves-title", label: "이동" }] : []),
  ];
  return (
    <div className="space-y-4 sm:space-y-5">
      <DataBanners dataMode={dataMode} statsAvailable={statsAvailable} />
      <PlayerHeader player={player} isMine={myIds.includes(player.id)} />
      {move && <PlayerMoveCard move={move} stories={winter?.stories.filter((s) => s.playerId === player.id).length ?? 0} />}
      <JumpNav targets={jumps} />
      {/* 넓은 화면: 왼쪽 흐름·영상·시즌 성적·한국인 통산 기록·비교·경기 기록·한 줄(MLB 중 위치·시즌별) | 오른쪽 기사·이동 기록.
          선수 정보(투타·키·생년월일·데뷔)와 소속팀 사진은 머리 카드 '프로필 · 소속팀 사진 ›' 창이다(이슈 #564) */}
      <div className="space-y-7 pt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_21.25rem] lg:items-start lg:gap-x-4 lg:space-y-0">
        <div className="min-w-0 space-y-7">
          {trend && (
            <Section
              id="trend-title"
              title="타격 흐름"
              aside="누적 · 리그 평균 대비"
              // 그래프 아래 설명 줄을 대신한다(이슈 #327). 중간 값은 표준 가중치로 어림해 마지막 점(MLB 공식)에 맞춰 옮긴 값이라 공식 값처럼 읽히지 않게 밝힌다(lib/wrcTrend)
              info={
                <InfoTip
                  title="타격 흐름"
                  lines={[
                    "'평균보다 12% 잘 침'은 리그 평균 타자를 100으로 한 값(wRC+ 112)이에요. 눈금은 평균보다 몇 % 위·아래인지예요",
                    "50타석부터 그려요",
                    "중간 값은 어림, 마지막 값만 MLB 공식이에요",
                    "옆으로 훑으면(마우스는 올리면) 그날까지 값이 보여요",
                  ]}
                />
              }
            >
              <WrcTrend points={trend} moves={moves ?? []} />
            </Section>
          )}
          {/* 기사는 휴대폰에선 흐름 아래, PC에선 오른쪽 칸(사용자 11-12: PC 오른쪽 칸은 관련 기사) */}
          {news.length > 0 && (
            <div className="lg:hidden">
              <PlayerNews id="news-title" news={news} photoUrl={player.photoUrl} player={player.nameKo} />
            </div>
          )}
          <PlayerVideos playerId={player.id} season={season} videos={videos} />
          {team && <PlayerTeam id="team-title" team={team} />}
          <SeasonSummary
            season={season}
            statsAvailable={statsAvailable}
            hitting={hitting}
            pitching={pitching}
            minorHitting={minorHitting}
            minorPitching={minorPitching}
            // 데이터 기준 시각은 시즌 성적 제목 옆. 서버가 아직 주지 않으면 빼고 그린다(이슈 #277)
            asOf={generatedAt ? formatAsOf(generatedAt) : undefined}
          />
          {/* 보조 칸이라 기록(/api/records)이 늦어도 본문이 기다리지 않게 따로 그린다 */}
          <Suspense fallback={null}>
            <PlayerKoreanRecords playerId={player.id} />
          </Suspense>
          {/* 두 선수 비교 줄(11-22 시안 1B)과 같은 경기에 나온 우리 선수(시안 2B). 위 칸과 같은 까닭으로 따로 그린다 */}
          <Suspense fallback={null}>
            <PlayerCompare playerId={player.id} nameKo={player.nameKo} mine={myIds} />
          </Suspense>
          <GameLog playerId={player.id} games={games} minorGames={minorGames} moves={moves ?? []} role={player.role} />
          {/* 숫자를 더 보고 싶은 사람만 여는 두 칸은 한 줄 → 창(이슈 #564) */}
          {(saber || seasons.length > 0) && (
            <div className="space-y-3">
              {saber && position && (
                <SheetRow
                  title={`MLB ${isHitterSaber(saber) ? "타자" : "투수"} 중에서`}
                  value={position.text}
                  stateKey="player-position"
                >
                  {position.ok ? <LeaguePosition saber={saber} bare /> : undefined}
                </SheetRow>
              )}
              {seasons.length > 0 && (
                <SheetRow title="시즌별 기록" value={seasonsRange(seasons)} stateKey="player-seasons">
                  <CareerSeasons seasons={seasons} bare />
                </SheetRow>
              )}
            </div>
          )}
        </div>
        {/* 오른쪽 칸: 기사(PC) + 이동 기록(메이저·마이너 오간 날짜).
            PC 기사는 본문 옆 보조 칸이라 aside(보조 영역 '기사')로 그려 낭독기 영역 목록에서 바로 간다(키보드로는 달력 버튼 30여 개 뒤).
            이동 기록은 휴대폰에서 본문 끝이라 그대로 둔다 */}
        <div className="min-w-0 space-y-7">
          {news.length > 0 && (
            <div className="hidden lg:block">
              <PlayerNews id="news-title-pc" news={news} photoUrl={player.photoUrl} player={player.nameKo} as="aside" />
            </div>
          )}
          {moves && <RosterMoves moves={moves} />}
        </div>
      </div>
    </div>
  );
}
