import type { Metadata } from "next";
import { getHome, getMyPlayers, getNewCounts, getPlayers } from "@/lib/api";
import { formatAsOf, formatDateRange } from "@/lib/format";
import { readMyPlayers } from "@/lib/myPlayers";
import ApiErrorNotice from "@/components/ApiErrorNotice";
import AppShape from "@/components/AppShape";
import DataBanners, { StatsFailedBanner } from "@/components/DataBanners";
import { MySkeleton } from "@/components/PageSkeleton";
import LeagueInfo from "@/components/LeagueInfo";
import FormCard from "@/components/my/FormCard";
import MyHeader from "@/components/my/MyHeader";
import { PhotoPriority } from "@/components/my/PhotoPriority";
import PillNav from "@/components/PillNav";
import PageSuspense from "@/components/PageSuspense";
import { WordGroup } from "@/components/Words";
import { shareMeta, SITE_NAME } from "@/lib/share";

// <title>: "내 선수 · KOR Leaguer". 사람마다 다른 화면이라 검색에는 올리지 않는다.
// 공유 미리보기도 홈 것이 아니라 이 화면 것으로(문구 점검 11-13: 홈 제목·설명이 그대로 나왔다)
const TITLE = "내 선수";
const DESCRIPTION = "내 선수의 최근 경기를 한곳에서 봐요.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: true },
  // 기간(?days=)은 보는 사람의 고르기라 공유 주소(og:url)에는 넣지 않는다. 내 선수는 받는 사람 기기의 선수로 보인다
  ...shareMeta(`${TITLE} · ${SITE_NAME}`, DESCRIPTION, "/my"),
};

const PERIODS = [7, 14, 30] as const;
type Period = (typeof PERIODS)[number];

/** ?days= 값. 7·14·30이 아니면 7 */
function parseDays(value: string | string[] | undefined): Period {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return (PERIODS as readonly number[]).includes(n) ? (n as Period) : 7;
}

export default function MyPage({ searchParams }: PageProps<"/my">) {
  return (
    <PageSuspense fallback={<MySkeleton />}>
      <MyContent searchParams={searchParams} />
    </PageSuspense>
  );
}

async function MyContent({ searchParams }: Pick<PageProps<"/my">, "searchParams">) {
  const days = parseDays((await searchParams).days);
  const ids = await readMyPlayers();
  // 홈 응답: 아무도 안 골랐을 때 샘플 띠에 쓸 데이터 상태, 비시즌 카드의 이적 소식(최근 14일)과 비시즌인지.
  // 30초 동안 재사용하는 응답이라(홈과 같다) 늘 받는다. 새 기사 수도 왕복을 늘리지 않게 함께 받고 비시즌일 때만 쓴다
  const [playersResult, myResult, homeResult, allNewCounts] = await Promise.all([
    getPlayers(),
    ids.length > 0 ? getMyPlayers(ids, days) : Promise.resolve(null),
    getHome(),
    ids.length > 0 ? getNewCounts(ids) : Promise.resolve({} as Record<number, number>),
  ]);
  // 제목 '내 선수'(MyHeader의 h1)를 그리기 전에 실패하면 안내 제목이 이 화면의 h1이다
  if (!playersResult.ok) return <ApiErrorNotice failure={playersResult.failure} level={1} />;

  // 카드 기록(/api/my)만 못 받았으면 화면 전체를 오류로 덮지 않는다. 제목과 '편집'(넣기·빼기·순서)은 쓸 수 있게 그리고
  // 카드 자리에 안내 한 줄(전수조사 L324, 선수 목록의 '시즌 기록을 불러오지 못했어요'와 같은 단계적 저하).
  // 그때 고른 선수는 쿠키 번호 중 명단에 있는 선수다(받았으면 api가 같은 기준으로 거른 카드 순서를 쓴다).
  // 명단에 있는 선수가 없으면(쿠키에 남은 번호가 모두 명단에서 빠짐) 받을 기록이 애초에 없어서 아무도 안 고른 화면과 같게 그린다:
  // '내 선수 0명'과 실패 띠 대신 빈 안내, 샘플 띠 상태는 /api/home에서(PR #301 리뷰)
  const known = ids.filter((id) => playersResult.data.some((p) => p.id === id));
  const myFailed = myResult != null && !myResult.ok && known.length > 0;
  const my = myResult?.ok ? myResult.data : null;
  const picked = my?.players ?? [];
  const selectedIds = myFailed ? known : picked.map((e) => e.player.id);
  const home = homeResult.ok ? homeResult.data : null;
  const status = my ?? home;
  // 고른 선수가 모두 시즌 합계 카드(시즌 끝·FA)면 기간이 뜻이 없다: 기간 알약·안내를 빼고 머리말을 시즌 합계로.
  // 머리말에 '비시즌이라' 같은 이유는 붙이지 않는다(문구 점검 11-13: 머리 줄에 이유 구절이 끼어 어색했다)
  const seasonView = picked.length > 0 && picked.every((e) => e.basis === "SEASON");
  // 비시즌 카드(사용자 12-13, 이슈 #566): 큰 타율 대신 이적 소식 · 새 기사 n건 · 시즌 숫자 한 줄. 시즌 중 카드는 그대로
  const offseason = home?.offseason != null;
  const newCounts = offseason ? allNewCounts : {};
  const moveOf = new Map((offseason ? (home?.moves?.players ?? []) : []).map((m) => [m.playerId, m]));
  const slots = {
    move: picked.some((e) => moveOf.has(e.player.id)),
    news: picked.some((e) => (newCounts[e.player.id] ?? 0) > 0),
  };
  // 기록을 받았으면 머리말 끝에 데이터 기준 시각(선수 목록 머리 줄과 같은 꼴, 이슈 #277). 기준 글은 한 덩어리로 줄을 넘기고
  // '·'는 '기준'에 붙여 줄 끝에 홀로 남지 않게 한다(375px에서는 기간·시즌 다음 줄로 통째로 내려간다)
  const subtitle = myFailed ? (
    `내 선수 ${selectedIds.length}명`
  ) : !my ? (
    "좋아하는 선수를 넣으면 기록을 한곳에서 볼 수 있어요"
  ) : (
    <>
      {seasonView
        ? `내 선수 ${picked.length}명 · ${my.season} 시즌 기록 `
        : `내 선수 ${picked.length}명 · ${formatDateRange(my.fromKst, my.toKst)} `}
      <WordGroup text={`·\u00a0${formatAsOf(my.generatedAt)}`} />
    </>
  );

  return (
    <div className="space-y-4">
      {/* 앱 로딩 뼈대가 다음 실행 때 같은 선수 수로 그려지게 앱에 알린다. 기록을 못 받았을 때는 알리지 않는다(korleaguer-app#54) */}
      {!myFailed && <AppShape my={picked.length} />}
      {status && <DataBanners dataMode={status.dataMode} statsAvailable={status.statsAvailable} />}
      {/* 쿠키에 남은 없는 선수 id는 빼고 넘긴다. 기록을 못 받았을 때도 같은 자리에 둔다(다시 받아도 새로 만들지 않아,
          별로 빼고 되돌린 뒤 포커스를 옮길 때 앞 선수 목록을 이어 본다: useFocusAfterRemove) */}
      <MyHeader subtitle={subtitle} players={playersResult.data} selectedIds={selectedIds} />

      {/* 아무도 안 골랐으면 위 '편집' 목록이 열려 있고 부제가 안내한다: 아래에 빈 카드를 또 두지 않는다(사용자 11-19, 전수조사 L399) */}
      {myFailed ? (
        <StatsFailedBanner title="내 선수 기록을 불러오지 못했어요" detail={null} />
      ) : my && picked.length > 0 ? (
        <>
          {!seasonView && (
            // 기간 고르기 옆 ⓘ: 카드의 '평균보다 12% 잘 침' 풀이(지표 이름은 화면에 쓰지 않는다, 사용자 11-21)
            <div className="flex items-center gap-1">
              <PeriodTabs days={days} />
              <LeagueInfo title="내 선수 기록" />
            </div>
          )}
          {/* 첫 줄(PC 세 칸) 카드만 무대 사진을 바로 받고, 나머지는 화면에 다가올 때 받는다(6명이면 화면 밖 사진까지 처음에 다 받았다).
              휴대폰 한 칸이면 2·3번째도 바로 받지만(사진 한 장 약 17KB) 서버는 칸 수를 모른다. 바로 받을지는 카드 props가 아니라
              감싸서 건넨다(카드는 "use cache"라 props가 캐시 열쇠다, PhotoPriority) */}
          <ul className="grid items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {picked.map((entry, index) => (
              <PhotoPriority key={entry.player.id} eager={index < 3}>
                <FormCard
                  entry={entry}
                  days={my.days}
                  season={my.season}
                  statsAvailable={my.statsAvailable}
                  winter={
                    offseason
                      ? { move: moveOf.get(entry.player.id) ?? null, newCount: newCounts[entry.player.id] ?? 0, slots }
                      : undefined
                  }
                />
              </PhotoPriority>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/** 기간 고르기: 7일 · 14일 · 30일(첫 칸에만 '최근'이 붙어 어긋났다. 어느 기간인지는 머리말 날짜가 말한다). 주소(?days=)로 바꾼다. 흰 바탕 띠 위로 파란 알약이 미끄러진다(토스 SegmentedControl처럼) */
function PeriodTabs({ days }: { days: Period }) {
  return (
    <PillNav
      label="기간"
      scroll={false}
      className="w-fit gap-0.5 rounded-full bg-surface p-1 shadow-[var(--shadow-card)]"
      // 칸 높이 32px: 같은 모양이라던 경기 달력 달 알약·바로 가기 탭과 맞춘다(28px로 4px 낮았다)
      itemClass="px-3 py-1.5 text-label"
      idleClass="text-muted hover:text-foreground"
      items={PERIODS.map((d) => ({
        href: d === 7 ? "/my" : `/my?days=${d}`,
        label: `${d}일`,
        current: d === days ? "page" : undefined,
      }))}
    />
  );
}
