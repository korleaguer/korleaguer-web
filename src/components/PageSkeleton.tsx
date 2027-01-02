import type { ReactNode } from "react";

/*
 * 화면별 로딩 뼈대(데이터를 받는 동안 보이는 회색 자리). 예전에는 모든 화면이 회색 줄 카드 하나(LoadingBlock)라 실제 화면보다
 * 짧고 모양도 달라서, 첫 화면에 바닥글이 먼저 보였다가 내용이 오면 밀려 내려갔다(NN/g Skeleton Screens, web.dev CLS, 전수조사).
 * 이제 화면마다 실제 배치(375px에서 잰 카드·줄 높이)를 닮은 뼈대를 두고, 뼈대 틀은 화면 높이(100dvh) 이상이라 바닥글이
 * 첫 화면에 나오지 않는다. 페이지 제목(h1)이 정해진 화면(선수·뉴스·기록)은 제목을 뼈대 밖에 그대로 둔다. 홈은 지금 운영 모양인 비시즌(이적 소식 카드 +
 * 성적표 줄 목록)을 닮게 그린다(HomeSkeleton). 앱 뼈대(korleaguer-app LoadingSkeleton)와 같은 회색 상자 방식이다.
 */

/**
 * 회색 막대 하나(글 한 줄·숫자·칩 자리). 색은 놓이는 곳에 따라: 카드 위는 카드 안 회색(surface-2),
 * 페이지 바탕 위(onPage)는 바탕보다 한 단계 진한 회색, 바탕 위 흰 알약 자리(white)는 카드 색
 */
function Bone({ className = "", onPage = false, white = false }: { className?: string; onPage?: boolean; white?: boolean }) {
  const tone = white ? "bg-surface" : onPage ? "bg-neutral-pill" : "bg-surface-2";
  // 모서리는 기본 알약(완전히 둥글게). 큰 숫자 자리처럼 모서리를 따로 주면(rounded-lg) 그것만 쓴다(같은 속성 클래스를 겹치지 않게)
  const shape = /(^|\s)rounded-/.test(className) ? "" : "rounded-full";
  return <div className={`${shape} ${tone} ${className}`} />;
}

/** 원(사진 자리) */
function Circle({ className = "" }: { className?: string }) {
  return <div className={`shrink-0 rounded-full bg-surface-2 ${className}`} />;
}

/**
 * 뼈대 틀: 화면 낭독기에는 '불러오는 중' 한 번만 읽히고, 눈에는 은은하게 깜빡이는 회색 자리가 보인다(동작 줄이기면 멈춤).
 * 화면 높이 이상으로 잡아 바닥글이 첫 화면에 먼저 보이지 않게 한다. className은 뼈대 배치(간격·격자)
 */
function Frame({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <div role="status" className="min-h-[100dvh]">
      <span className="sr-only">불러오는 중</span>
      <div aria-hidden className={`animate-pulse motion-reduce:animate-none ${className}`}>
        {children}
      </div>
    </div>
  );
}

/** 카드 밖 섹션 제목 자리(text-title 26px + 아래 10px) */
function SectionTitle({ className = "w-36" }: { className?: string }) {
  return <Bone onPage className={`mb-2.5 h-[1.625rem] ${className}`} />;
}

/** 글 한 줄 자리: 줄 높이(h)만큼 칸을 잡고 그 가운데 회색 막대(bone 클래스)를 둔다. 실제 글줄과 높이를 맞추려고 쓴다 */
function Line({ h, bone }: { h: string; bone: string }) {
  return (
    <div className={`flex items-center ${h}`}>
      <Bone className={bone} />
    </div>
  );
}

/**
 * 성적표 목록 한 줄(SeasonReportList): 사진 44px | 이름·판정·상태·숫자 줄(lines: 둘째 줄부터 막대 폭) | 작은 달별 막대 84×30.
 * second가 있으면 사진만큼 들인 둘째 줄(거론 구단·이번 겨울 기사). 막대는 늘 보인다(이슈 #325: 펼침 없이 아래 창·PC 오른쪽 칸으로 본다)
 */
function ReportRowSkeleton({ lines, second = false, h }: { lines: string[]; second?: boolean; h: string }) {
  // h: 줄 전체 높이(위 구분선 1px 포함). 운영 줄은 글줄 수·기사 줄 유무에 따라 106·125·127px라 값으로 맞춘다
  return (
    <div className={`flex flex-col ${h}`}>
      <div className={`grid flex-1 grid-cols-[44px_minmax(0,1fr)_84px] items-center gap-x-3 pt-3 ${second ? "pb-1" : "pb-3"}`}>
        <Circle className="size-11" />
        <div>
          <Line h="h-[1.375rem]" bone="h-4 w-[4.5rem]" />
          {lines.map((w, i) => (
            <Line key={i} h="h-5" bone={`h-3 ${w}`} />
          ))}
        </div>
        {/* 작은 달별 막대: 칸 가운데(평균) 위아래로 높이가 다른 여섯 막대 */}
        <div className="flex h-[30px] w-[84px] items-end gap-1 px-0.5">
          {["h-[18px]", "h-[13px]", "h-[22px]", "h-[11px]", "h-[16px]", "h-[8px]"].map((h, i) => (
            <div key={i} className={`flex-1 rounded-t-[3px] bg-surface-2 ${h}`} />
          ))}
        </div>
      </div>
      {second && (
        <div className="pb-2 pl-14">
          <Line h="h-6" bone="h-3 w-[85%]" />
        </div>
      )}
    </div>
  );
}

/** PC 오른쪽 칸 안(자세히, 375px에서 잰 359px 폭 기준): 한 줄 흐름 → 달별 막대(범례·여섯 칸·안내) → MLB 안 위치 세 줄 → 선 아래 별·링크 */
function ReportPanelSkeleton() {
  return (
    <div>
      <Line h="h-[1.375rem]" bone="h-4 w-60" />
      <div className="mt-3 flex h-4 items-center justify-between">
        <Bone className="h-3 w-16" />
        <Bone className="h-3 w-24" />
      </div>
      <div className="mt-1.5 grid h-[5.375rem] grid-cols-6 items-end">
        {["h-6", "h-[1.375rem]", "h-7", "h-4", "h-5", "h-2.5"].map((h, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5 px-[9px]">
            <Bone className="h-3 w-6" />
            <div className={`w-full rounded-t-[5px] rounded-b-[2px] bg-surface-2 ${h}`} />
            <Bone className="mb-0.5 h-2.5 w-5" />
          </div>
        ))}
      </div>
      <Line h="mt-1 h-4" bone="h-3 w-48" />
      <div className="mt-4 space-y-2">
        <Line h="h-5" bone="h-3 w-28" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex h-7 items-center gap-3">
            <Bone className="h-3 w-8" />
            <Bone className="h-2 flex-1" />
            <Bone className="h-3 w-12" />
          </div>
        ))}
      </div>
      <div className="mt-4 flex h-[3.0625rem] items-center justify-between border-t border-line pt-1">
        <Circle className="size-6" />
        <Bone className="h-3.5 w-20" />
      </div>
    </div>
  );
}

/**
 * 홈: 맨 위 '이번 겨울 이적 소식' 카드 + 비시즌 성적표(흰 카드 한 장 안 줄 목록, 펼친 줄 없음).
 * 성적표 자리는 예전 '내 선수' 무대 카드 격자였는데, 성적표가 줄 목록으로 바뀌어(#286) 모양·높이가 달랐다(전수조사 L253).
 * 375px에서 성적표 섹션 전체(제목·요약 줄 포함) 790px, 그중 흰 카드 720px로 운영(선수 여섯 명)과 맞춘다(11-22 측정, 이슈 #406). 줄 높이 기준은 운영 줄이다: 기사 한 줄 있는 줄 106px(글줄 둘)·127px(글줄 셋), 기사 없는 줄 125px(글줄 넷). 줄 위 구분선 1px 포함.
 * 맨 위 카드는 이적 소식 카드(WinterMovesCard, 이슈 #690)에 맞춘다(이슈 #631). 전에는 옛 포스팅 카드(132px) 모양이라 이적 소식 카드(256px)가
 * 오면 75px 밀렸다. 줄 높이는 실제와 같다: 한 문장(두 줄) 있는 줄 93px, 문장 없는 줄 68px. 1월 2일 운영 녹화처럼 문장 있는 줄 둘 + 없는 줄 하나다.
 * 포스팅 협상 중인 선수가 있으면 포스팅 카드가 그 위에 오고, 이적 소식이 없으면 성적표가 맨 위다(그만큼 밀린다).
 * 이 뼈대는 getHome()보다 먼저 그리는 Suspense fallback이라 시즌 여부를 모른다. 그래서 시즌 중 홈(층)과는 모양·높이가 다르다
 */
export function HomeSkeleton() {
  return (
    <Frame className="space-y-7">
      <section>
        <SectionTitle className="w-44" />
        {/* 이적 소식 줄: 사진 44px · [이름 ● 종류 · 날짜] / 한 문장 두 줄. PC는 한 줄 세 칸 */}
        <div className="card divide-y divide-line px-4 lg:grid lg:grid-cols-3 lg:gap-x-12 lg:divide-y-0 lg:px-5">
          {[true, true, false].map((sentence, i) => (
            <div key={i} className={`flex gap-x-3 py-3 ${sentence ? "items-start" : "items-center"}`}>
              <Circle className="size-11" />
              <div className="min-w-0 grow">
                <div className="flex h-[1.38125rem] items-center gap-1.5">
                  <Bone className="h-4 w-14" />
                  <Bone className="h-3 w-24" />
                </div>
                {sentence && (
                  <div className="mt-0.5">
                    <Line h="h-[1.40625rem]" bone="h-3.5 w-full" />
                    <Line h="h-[1.40625rem]" bone="h-3.5 w-3/4" />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section>
        <SectionTitle className="w-40" />
        {/* 흐린 요약 한 줄('2027 개막 D-128 · …') */}
        <div className="-mt-0.5 mb-3 flex h-4 items-center px-1">
          <Bone onPage className="h-3 w-48" />
        </div>
        <div className="card px-4 pb-1">
          {/* 휴대폰은 펼친 줄 없는 목록, PC는 왼쪽 목록 + 오른쪽 고른 선수 칸(SeasonReportRows) */}
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-x-6">
          <div className="divide-y divide-line">
            <ReportRowSkeleton h="h-[106px]" lines={["w-40"]} second />
            <ReportRowSkeleton h="h-[127px]" lines={["w-28", "w-40"]} second />
            <ReportRowSkeleton h="h-[125px]" lines={["w-32", "w-24", "w-36"]} />
            <ReportRowSkeleton h="h-[125px]" lines={["w-28", "w-20", "w-40"]} />
            <ReportRowSkeleton h="h-[106px]" lines={["w-36"]} second />
            <ReportRowSkeleton h="h-[127px]" lines={["w-24", "w-40"]} second />
          </div>
          <div className="mb-4 mt-3 hidden rounded-2xl border border-line p-4 lg:block">
            <div className="flex items-start gap-3">
              <Circle className="size-11" />
              <div className="flex-1">
                <Line h="h-[1.375rem]" bone="h-4 w-[4.5rem]" />
                <Line h="h-5" bone="h-3 w-40" />
              </div>
            </div>
            <div className="mt-3">
              <ReportPanelSkeleton />
            </div>
          </div>
          </div>
        </div>
      </section>
    </Frame>
  );
}

/**
 * 선수 화면 맨 위 선수 알약 줄 자리(알약 40px + 위아래 4px). 흰 알약 여섯 개. '불러오는 중'은 아래 본문 뼈대(PlayerSkeleton)가 한 번 읽는다
 */
export function PlayerPickerSkeleton() {
  return (
    <div aria-hidden className="-mx-3 flex gap-2 overflow-hidden px-3 py-1 animate-pulse motion-reduce:animate-none sm:-mx-6 sm:px-6">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Bone key={i} white className="h-10 w-[5.5rem] shrink-0" />
      ))}
    </div>
  );
}

/** 선수 화면: 팀 색 띠·96px 사진이 있는 머리 카드, 바로 가기 탭 줄, 첫 칸(제목 + 흰 카드) */
export function PlayerSkeleton() {
  return (
    <Frame className="space-y-4 sm:space-y-5">
      <div className="card overflow-hidden">
        <div className="h-[68px] bg-surface-2" />
        <div className="-mt-11 px-4 pb-4 sm:px-5 sm:pb-5">
          <div className="flex items-end justify-between gap-3">
            <Circle className="size-24 border-4 border-surface" />
            <Bone className="mb-1 h-8 w-[6.5rem]" />
          </div>
          <Bone className="mt-2 h-[1.875rem] w-24 rounded-lg" />
          {/* 영문 이름 · 등번호(text-micro 16px), 기본 정보 한 줄(text-meta 19.5px), '프로필 · 소속팀 사진 ›' 누름 줄(44px, 아래로 8px 겹침, 이슈 #564).
              줄 높이를 실제와 같게 둬서 머리 카드 아래 끝이 실제(375px 260px)와 맞는다(이슈 #631, 전에는 12px 짧았다) */}
          <Line h="mt-0.5 h-4" bone="h-3 w-32" />
          <Line h="mt-2 h-[1.21875rem]" bone="h-3.5 w-3/4 max-w-72" />
          <Line h="-mb-2 mt-1 h-11" bone="h-3.5 w-36" />
        </div>
      </div>
      {/* 바로 가기 탭(PC에는 없다): 폼·기사·영상·성적·경기·팀·이동 */}
      <div className="flex gap-1.5 py-2 lg:hidden">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Bone key={i} onPage className="h-8 w-[3.125rem]" />
        ))}
      </div>
      {/* 첫 칸: 제목 + 흰 카드. 타자는 타격 흐름 그래프, 투수·적은 표본 타자는 기사나 시즌 성적이라 칸 안은 그리지 않는다 */}
      <div className="pt-2 lg:max-w-[calc(100%-22.25rem)]">
        <SectionTitle className="w-28" />
        <div className="card h-64" />
      </div>
    </Frame>
  );
}

/** 뉴스 탭(제목 '뉴스' 아래): 선수 알약 줄(PC는 왼쪽 칸), 이번 주 이야기 줄, 날짜 이름표 + 주제 카드 하나 + '그 밖의 소식' 카드 */
export function NewsSkeleton() {
  return (
    <Frame className="space-y-3 lg:grid lg:grid-cols-[12rem_minmax(0,48rem)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-6 lg:gap-y-3 lg:space-y-0">
      <div className="flex gap-2 overflow-hidden py-1 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:flex-col">
        {["w-14", "w-[6.5rem]", "w-[6.5rem]", "w-[6.5rem]", "w-[6.5rem]"].map((w, i) => (
          <Bone key={i} white className={`h-10 shrink-0 lg:w-full ${w}`} />
        ))}
      </div>
      <div className="flex gap-1.5 overflow-hidden py-1 lg:col-start-2 lg:row-start-1">
        {["w-9", "w-[4.75rem]", "w-[3.625rem]", "w-16", "w-16"].map((w, i) => (
          <Bone key={i} onPage className={`h-9 shrink-0 ${w}`} />
        ))}
      </div>
      <div className="lg:col-start-2 lg:row-start-2">
        <Bone onPage className="mb-1.5 ml-1 h-4 w-10" />
        <div className="space-y-2.5">
          <div className="card px-4 py-1">
            <div className="flex min-h-[max(2.75rem,44px)] items-center justify-between">
              <Bone className="h-5 w-32" />
              <Bone className="h-4 w-14" />
            </div>
            <NewsRowBone className="pb-3 pt-1" />
          </div>
          <div className="card px-4 py-1">
            <Bone className="mt-3 h-5 w-24" />
            <div className="divide-y divide-line">
              {[0, 1, 2, 3].map((i) => (
                <NewsRowBone key={i} className="py-3" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/** 뉴스 탭 기사 한 줄 자리: 출처 줄, 제목 두 줄, 썸네일 */
function NewsRowBone({ className }: { className: string }) {
  return (
    <div className={`flex gap-3 ${className}`}>
      <div className="flex-1 space-y-2">
        <Bone className="h-3 w-36" />
        <Bone className="h-4 w-full" />
        <Bone className="h-4 w-2/3" />
      </div>
      <div className="h-[66px] w-[88px] shrink-0 rounded-xl bg-surface-2" />
    </div>
  );
}

/** 기사 한 건: 카드 안 제목 세 줄, 출처 줄, 2:1 사진(640px 이상 288px), 요약 본문, 원문 보기 버튼 */
export function ArticleSkeleton() {
  return (
    <Frame className="mx-auto max-w-2xl">
      <div className="card p-4 sm:p-6">
        <div className="space-y-2.5">
          <Bone className="h-5 w-full" />
          <Bone className="h-5 w-full" />
          <Bone className="h-5 w-2/3" />
        </div>
        <Bone className="mt-3.5 h-3.5 w-48" />
        <div className="mt-3 aspect-[2/1] rounded-xl bg-surface-2 sm:aspect-auto sm:h-72" />
        <div className="mt-4 space-y-3">
          {["w-full", "w-full", "w-11/12", "w-full", "w-2/3", "w-full", "w-full", "w-1/2"].map((w, i) => (
            <Bone key={i} className={`h-4 ${w}`} />
          ))}
        </div>
        <div className="mt-5 h-11 rounded-xl bg-surface-2" />
      </div>
    </Frame>
  );
}

/** 기록 화면의 선수 줄(순위·다음에 넘을 기록): 사진 · 이름과 한 줄 · 오른쪽 숫자 */
function RecordRowSkeleton() {
  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-2.5">
      <Circle className="size-11" />
      <div className="flex-1 space-y-2">
        <Bone className="h-4 w-20" />
        <Bone className="h-3 w-36" />
      </div>
      <Bone className="h-6 w-12 rounded-lg" />
    </div>
  );
}

/**
 * 기록 화면(제목 '기록' 아래): 한 줄 설명 + 왼쪽 칸(넘은 기록 · 다음에 넘을 기록) + 오른쪽 칸(통산 순위, 휴대폰은 아래).
 * 맨 위 '넘은 기록'은 실제 줄(PassedRow: 작은 사진 28px · 이름 줄 22px / 넘은 선수 한 줄 19.5px, 줄 64px)과 높이를 맞춘다(이슈 #631).
 * 비시즌 운영 모양(넘은 기록이 맨 위, 일곱 줄)이다. 시즌 중에는 '다음에 넘을 기록'이 맨 위라 모양이 다르다
 */
export function RecordsSkeleton() {
  return (
    <Frame className="space-y-4">
      <div className="flex h-[1.21875rem] items-center px-1">
        <Bone onPage className="h-3.5 w-40" />
      </div>
      <div className="space-y-7 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:space-y-0">
        <div className="space-y-7">
          <section>
            <SectionTitle className="w-40" />
            <div className="card divide-y divide-line overflow-hidden">
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-2.5">
                  <Circle className="size-7" />
                  <div className="min-w-0 flex-1">
                    <div className="flex h-[1.38125rem] items-center justify-between gap-3">
                      <Bone className="h-4 w-16" />
                      <Bone className="h-3 w-14" />
                    </div>
                    <Line h="mt-0.5 h-[1.21875rem]" bone="h-3 w-48" />
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section>
            <SectionTitle className="w-40" />
            <div className="card divide-y divide-line overflow-hidden">
              {[0, 1, 2, 3].map((i) => (
                <RecordRowSkeleton key={i} />
              ))}
            </div>
          </section>
        </div>
        <section>
          <SectionTitle className="w-28" />
          <div className="card divide-y divide-line overflow-hidden">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <RecordRowSkeleton key={i} />
            ))}
          </div>
        </section>
      </div>
    </Frame>
  );
}

/**
 * 이적 소식(MovesView). 줄 높이는 실제와 같다(이슈 #631):
 * - 목록(/moves): 화면 제목(30px) 아래 선수마다 카드. 머리(사진 44px, 68px) 아래 묶음 줄(종류 / 날짜·건수, 줄 64.5px. 거론 팀 로고는 있는 줄만이라 그리지 않는다).
 *   첫 카드는 1월 2일 운영 녹화처럼 다섯 줄, 다음 카드는 세 줄이다. 전에는 제목 자리가 없어 첫 카드가 46px 내려갔다.
 * - 선수 페이지(player): 휴대폰은 목록 대신 선수 칸 하나(머리 + 묶음마다 머리 42px와 기사 줄 89px). 실제는 첫 화면보다 길어서
 *   뼈대도 첫 화면 끝까지 닿게 묶음 둘(기사 넷 · 셋)을 둔다. 전에는 255px라 내용이 오면 아래가 485px 늘었다.
 * PC는 왼쪽 목록(제목 포함) + 오른쪽 선수 칸(제목 줄만큼 내림)이다
 */
export function MovesSkeleton({ player = false }: { player?: boolean }) {
  const listCard = (key: number, rows: number) => (
    <div key={key} className="card px-4">
      <div className="flex items-center gap-3 pb-2 pt-4">
        <Circle className="size-11" />
        <div>
          <Line h="h-[1.38125rem]" bone="h-4 w-16" />
          <Line h="h-4" bone="h-3 w-20" />
        </div>
      </div>
      <div className="divide-y divide-line pb-1">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="py-3">
            <Line h="h-[1.40625rem]" bone="h-4 w-36" />
            {/* 홈 카드에 나온 소식 하나에만 한 문장(두 줄)이 붙는다 */}
            {i === 0 && (
              <div className="mt-0.5">
                <Line h="h-[1.40625rem]" bone="h-4 w-full" />
                <Line h="h-[1.40625rem]" bone="h-4 w-2/3" />
              </div>
            )}
            <Line h="mt-0.5 h-4" bone="h-3 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
  const story = (i: number) => (
    <div key={i} className="py-3">
      <Line h="h-[1.40625rem]" bone="h-4 w-full" />
      <Line h="h-[1.40625rem]" bone="h-4 w-2/3" />
      <Line h="mt-1 h-4" bone="h-3 w-28" />
    </div>
  );
  const playerCard = (
    <div className="card px-4 pb-1 pt-4 lg:px-5 lg:pt-5">
      <div className="flex items-center gap-3">
        <Circle className="size-11" />
        <div className="flex-1">
          <Line h="h-[1.625rem]" bone="h-5 w-40" />
          <Line h="h-4" bone="h-3 w-24" />
        </div>
      </div>
      {[4, 3].map((stories, g) => (
        <div key={g} className="mt-3 border-t border-line pt-3">
          <div className="pb-1">
            <Line h="h-[1.38125rem]" bone="h-4 w-28" />
            <Line h="h-4" bone="h-3 w-24" />
          </div>
          <div className="divide-y divide-line">{Array.from({ length: stories }, (_, i) => story(i))}</div>
        </div>
      ))}
    </div>
  );
  return (
    <Frame className="lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
      <div className={player ? "hidden lg:block" : undefined}>
        <div className="flex h-[1.875rem] items-center px-1">
          <Bone onPage className="h-6 w-52" />
        </div>
        <div className="mt-4 space-y-3">
          {listCard(0, 5)}
          {listCard(1, 3)}
        </div>
      </div>
      <div className={player ? "lg:mt-[2.875rem]" : "hidden lg:mt-[2.875rem] lg:block"}>{playerCard}</div>
    </Frame>
  );
}
