import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { CardStatus, CardStatusKind, MyPlayer, NewsHeadline, SeasonReport, SeasonTier } from "@/lib/api";
import { formatEra, formatMonthDay, formatRate, kstDayKey } from "@/lib/format";
import { leagueFlow, leagueWords, type LeagueWords } from "@/lib/leagueWords";
import { newsHref } from "@/lib/news";
import ExternalLinkIcon from "@/components/ExternalLinkIcon";
import MyPlayerToggle from "@/components/MyPlayerToggle";
import StarIcon from "@/components/StarIcon";
import { type BadgeTone, levelKo, statusBadge } from "@/lib/playerStatus";
import LinkedTeams from "@/components/home/LinkedTeams";
import MonthLine, { MonthSpark } from "@/components/home/MonthLine";
import StatLine from "@/components/StatLine";
import SeasonReportRows, { type ReportRow } from "@/components/SeasonReportRows";
import LeaguePositionCompact from "@/components/home/LeaguePositionCompact";
import LinkArrow from "@/components/LinkArrow";

/** 잘한 시즌 판정. 판정 글자를 주황으로(좋은 활약 색, The Hot Is Earned Rule) */
const HOT_TIERS: ReadonlySet<SeasonTier> = new Set(["GOOD", "SHORT_GOOD"]);

/** 상태 점 색: 위기 빨강 · 복귀 초록 · 콜업 파랑 · 이적 보라 · 그 밖 회색(DESIGN.md 신호색) */
const STATUS_DOT: Record<BadgeTone, string> = {
  danger: "bg-danger-fg",
  success: "bg-success-fg",
  accent: "bg-accent",
  fa: "bg-fa-fg",
  neutral: "bg-muted",
};

/** 상태가 이미 말하는 겨울 이동(같은 말 두 번 금지): 'FA 20일째' 옆 'FA 선언' 등 */
const SAID_BY_STATUS: Partial<Record<CardStatusKind, readonly string[]>> = {
  FA: ["FA 선언"],
  DFA: ["지명 할당(DFA)"],
  IL: ["부상자 명단 등재", "부상자 명단 이동"],
  SUSPENDED: ["출장 정지"],
};

/** 거론 구단 둘째 줄에 이름을 쓰는 구단 수(나머지는 '외 n곳'). 휴대폰 한 줄에 들어가는 만큼 */
const LINKED_IN_LINE = 2;

/**
 * 둘째 줄 글자 칸(거론 구단·이번 겨울 기사): 보통은 한 줄 말줄임에 위아래 4px(글자 칸 높이 24px, 기사 줄의 누름 높이는 NewsLine이 44px로 넓힌다).
 * 줄 폭이 19.5rem보다 좁으면(큰 글씨) 자르지 않고 세 줄까지 흘린다. 이때 줄 수를 자르는 칸 안에 위아래 여백이 있으면
 * 그 여백 안으로 넷째 줄 윗부분이 비쳐 보여서(앱 2배에서 확인) 여백을 칸 바깥(margin)으로 옮긴다
 */
const SECOND_LINE =
  "truncate py-1 text-caption @max-[19.5rem]:my-1 @max-[19.5rem]:line-clamp-3 @max-[19.5rem]:whitespace-normal @max-[19.5rem]:py-0";

/**
 * 목록 줄 숫자 하나: '143경기'(games), '평균보다 12% 잘 침'(plus, 리그 대비 말), '타율 .276'(rate).
 * 숫자만 굵게 쓰려고 이름표와 값을 나눠 둔다
 */
interface Stat {
  kind: "games" | "plus" | "rate";
  /** '경기'·'등판'(값 뒤), '타율'·'평균자책점'(값 앞). plus는 쓰지 않는다(words가 말한다) */
  label: string;
  value: string;
  /** plus만: 리그 대비 말(사용자 11-21: 지표 이름 wRC+·ERA+는 화면에 쓰지 않는다). said는 흐름 제목이 같은 말을 되풀이하는지 견줄 서버 쪽 글 */
  words?: LeagueWords;
  said?: string;
  /** 마이너 합계일 때 맨 앞 칸에 한 번 붙이는 단계 이름('트리플A'). 없으면 null */
  level: string | null;
}

/** 목록 줄 숫자 하나를 글자로: 마이너 단계 이름(첫 칸), 리그 대비 말, '타율 .276'·'143경기'. 숫자만 굵게 */
function statNode(s: Stat | undefined): ReactNode {
  if (!s) return null;
  return (
    <>
      {s.level && `${s.level} `}
      {s.words ? (
        <>
          {s.words.lead}
          {s.words.num && <span className="font-bold text-foreground">{s.words.num}</span>}
          {s.words.tail}
        </>
      ) : (
        <>
          {s.kind !== "games" && `${s.label} `}
          <span className="font-bold text-foreground">{s.value}</span>
          {s.kind === "games" && s.label}
        </>
      )}
    </>
  );
}

/**
 * 홈 '2026 시즌 성적표'(사용자 11-17 '목록 + 누르면 펼치기', 이슈 #276). 카드 6장(휴대폰 3,705px)을 흰 카드 한 장 안 한 줄 목록으로
 * 바꿔 선수끼리 판정·같은 숫자·한 해 모양(작은 달별 꺾은선)을 한눈에 견주고, 줄을 누르면 줄에 없는 것만 아래 창(PC는 오른쪽 칸)으로 보인다(이슈 #325)
 * (한 줄 흐름·달별 꺾은선·MLB 안 위치·거론 구단·별·기사 모두 보기·선수 페이지).
 * entries는 보일 순서(내 선수 먼저 → 시즌 판정 순)이고, 성적표가 없는 선수도 이름·상태·숫자로 한 줄을 둔다.
 */
export default function SeasonReportList({
  entries,
  reports,
  myIds,
  eagerPhotos = 0,
}: {
  entries: MyPlayer[];
  reports: SeasonReport[];
  myIds: number[];
  /**
   * 사진을 바로 받을(eager) 앞 줄 수. 이 목록이 홈 맨 위일 때(MLB 도전 카드가 없을 때) 첫 화면 안 줄만(전수조사 L270).
   * 기본 0: 모두 화면에 다가올 때 받는다(lazy)
   */
  eagerPhotos?: number;
}) {
  const byId = new Map(reports.map((r) => [r.playerId, r]));
  const rows = entries.map((entry, i) =>
    buildRow(entry, byId.get(entry.player.id) ?? null, myIds.includes(entry.player.id), i < eagerPhotos),
  );
  return (
    <div className="card px-4 pb-1">
      <SeasonReportRows rows={rows} />
    </div>
  );
}

function buildRow(entry: MyPlayer, report: SeasonReport | null, isMine: boolean, eagerPhoto: boolean): ReportRow {
  const { player } = entry;
  const pitcher = player.role === "PITCHER";
  // 성적표는 모두 끝난 시즌이라 '시즌 끝'은 쓰지 않는다(사용자 11-13 시안 C). FA·국내 복귀 등은 그대로
  const status = entry.status?.kind === "SEASON_OVER" ? null : entry.status;
  const stats = statsOf(entry, report, pitcher);
  const months = report?.months ?? [];
  // 거론 구단: 기사로 거론된 구단만(한 번 거른 것을 둘째 줄과 알약이 함께 쓴다)
  const linkedTeams = report?.linkedTeams?.teams.filter((t) => t.linked > 0) ?? [];
  const linked = linkedTeams.length > 0 ? report?.linkedTeams ?? null : null;
  const news = latest(report?.news ?? []);
  const flow = flowOf(report, stats);
  const moves = (report?.winterMoves ?? []).filter((m) => !(status && SAID_BY_STATUS[status.kind]?.includes(m.label)));
  // MLB 안 위치: 칸이 아예 없으면(옛 api) 그리지 않는다. 서버는 위치를 못 읽으면 모두 null로 주므로(korleaguer-server#179)
  // 메이저에서 뛴 선수인데 null이면 '메이저 기록이 없어'라고 지어내지 않고 줄을 뺀다. 시즌 합계가 아예 없으면(개막 직전 주처럼
  // 상태가 '시즌 끝'이 아니게 된 때) 메이저에서 뛰었는지 모르므로 역시 지어내지 않는다(메이저 0경기라고 확인될 때만 그 문장)
  const majorGames = entry.seasonTotals ? (entry.seasonTotals.mlb?.games ?? 0) : null;
  const position =
    !report || (report.saber === null && majorGames !== 0) ? null : (
      <LeaguePositionCompact
        saber={report.saber}
        pitcher={pitcher}
        minorNumbers={report.level === "MINORS"}
        // 한 줄 흐름이 이미 메이저에서 뛴 양을 말하면('7월 미네소타에서 메이저 4경기') 표본이 적어 위치가 없다는 줄은
        // 같은 말이라 쓰지 않는다(같은 카드 안 같은 말 두 번 금지). 위치 막대가 있을 때는 그대로 그린다
        sampleSaid={flow != null && /메이저 \d+(경기|등판)/.test(flow)}
      />
    );

  const head = (
    <>
      {/* 이름·판정·상태는 한 줄에, 모자라면 덩어리째 다음 줄로. 사이 6px: 375px 휴대폰에서 '김혜성 트리플A에서 보낸 시즌'이
          고른 그림처럼 한 줄에 든다(8px이면 글자 칸 167px을 0.4px 넘어 판정이 다음 줄로 갔다) */}
      <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="whitespace-nowrap text-heading">
          {player.nameKo}
          {isMine && (
            <>
              <StarIcon filled className="ml-1 inline-block size-3.5 align-[-1px] text-accent-ink" />
              <span className="sr-only">(내 선수)</span>
            </>
          )}
        </span>
        {/* 판정은 알약 대신 글자+색(누를 수 없는 이름표, 사용자 11-17 '텍스트가 나아'). 잘한 시즌만 주황, 나머지는 진회색 */}
        {report && (
          <span className={`text-label ${HOT_TIERS.has(report.tier) ? "text-hot-ink" : "text-neutral-pill-fg"}`}>
            {report.label}
          </span>
        )}
        {status && <StatusText status={status} />}
      </span>
      {stats.length > 0 && (
        // 고른 그림처럼 12px(Caption)에 숫자만 굵게. 칸이 좁으면 모든 줄이 '경기 · 타율 / 판정' 두 줄 꼴, 넓으면 한 줄(StatLine)
        <StatLine
          className="mt-0.5 text-caption text-muted"
          games={statNode(stats.find((s) => s.kind === "games"))}
          verdict={statNode(stats.find((s) => s.kind === "plus"))}
          rate={statNode(stats.find((s) => s.kind === "rate"))}
        />
      )}
    </>
  );

  const second = linked ? (
    <p className={`${SECOND_LINE} tabular-nums`}>
      <span className="font-semibold text-muted">거론 구단</span>{" "}
      {linkedTeams.slice(0, LINKED_IN_LINE).map((t, i) => (
        <Fragment key={t.abbreviation}>
          {i > 0 && " · "}
          {t.nameKo} <span className="font-semibold">{t.linked}건</span>
        </Fragment>
      ))}
      {linkedTeams.length > LINKED_IN_LINE && ` · 외 ${linkedTeams.length - LINKED_IN_LINE}곳`}
    </p>
  ) : news ? (
    <NewsLine news={news} />
  ) : null;

  const panel = (
    <>
      {flow && <p className="text-heading">{leagueFlow(flow)}</p>}
      {/* 달별 꺾은선과 MLB 안 위치: 아래 창·오른쪽 칸 안이라 늘 위아래로 쌓는다(화면 폭 기준 두 칸은 좁은 칸에서 찌그러진다, 이슈 #325) */}
      {(months.length > 0 || position) && (
        <div>
          {months.length > 0 && <MonthLine months={months} pitcher={pitcher} />}
          {position}
        </div>
      )}
      {/* FA 선수: 노시환 MLB 도전 카드와 같은 '행선지로 거론된 구단'(누르면 기사 창, 이슈 #191) */}
      {linked && (
        <LinkedTeams counts={linked} sheetKey={`player-${player.id}`} className="mt-4" playerPhotoUrl={player.photoUrl} />
      )}
      {/* 상태가 말하지 않는 겨울 이동(트레이드·계약 등). 'FA 선언'은 'FA n일째'가 이미 말한다.
          이동 기록은 시각 없이 미국 날짜만 와서 '미국'을 붙인다(DESIGN.md 날짜 규칙, 전수조사 L255): 한 건이면
          '11월 3일(미국) 계약', 여러 건이면 날짜마다 붙이지 않고 이름표 뒤에 한 번 '(미국 날짜)' */}
      {moves.length > 0 && (
        <p className="mt-3 text-meta text-muted tabular-nums">
          {moves.length > 1 ? "이번 겨울 이동(미국 날짜)" : "이번 겨울 이동"}{" "}
          {moves.map((m, i) => (
            <Fragment key={`${m.date}-${m.label}`}>
              {i > 0 && " · "}
              <span className="whitespace-nowrap">
                {formatMonthDay(m.date)}
                {moves.length > 1 ? "" : "(미국)"} <span className="font-semibold text-foreground">{m.label}</span>
              </span>
            </Fragment>
          ))}
        </p>
      )}
      {/* 맨 아래: 내 선수 별 · 이 선수 기사(뉴스 탭) · 선수 페이지(예전 카드는 어디를 눌러도 선수 페이지로 갔다) */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 border-t border-line pt-1">
        <MyPlayerToggle playerId={player.id} nameKo={player.nameKo} initialOn={isMine} variant="icon" className="-ml-2" />
        <span className="ml-auto flex flex-wrap items-center justify-end gap-x-4">
          {(report?.news?.length ?? 0) > 0 && (
            <TextLink href={newsHref(player.nameKo)}>{`${player.nameKo} 기사 모두 보기`}</TextLink>
          )}
          <TextLink href={`/players/${player.id}`}>
            <span className="sr-only">{`${player.nameKo} `}</span>
            선수 페이지
          </TextLink>
        </span>
      </div>
    </>
  );

  return {
    id: player.id,
    photo: { nameKo: player.nameKo, photoUrl: player.photoUrl, teamAbbr: player.teamAbbr, photoTeamAbbr: player.photoTeamAbbr, eager: eagerPhoto },
    head,
    spark: months.length > 0 ? <MonthSpark months={months} pitcher={pitcher} /> : null,
    second,
    secondInPanel: linked != null,
    panel,
    sheetKey: linked ? `player-${player.id}` : null,
  };
}

/**
 * 목록 줄 숫자: 선수마다 같은 세 칸, 경기 수 먼저(카드 통일). 타자 '143경기 · 평균보다 12% 잘 침 · 타율 .276',
 * 투수 '36등판 · 평균보다 5% 잘 막음 · 평균자책점 3.91'. 타율 하나로 시즌을 판단하지 않게 리그 대비(wRC+·ERA+)를 말로 풀어 함께 둔다
 * (사용자 11-13·11-17, 지표 이름은 화면에서 빼고 ⓘ로: 11-21).
 * 숫자는 서버가 정한 단계(report.level)의 시즌 합계이고, wRC+·ERA+도 같은 단계다(korleaguer-server#179). 값이 없으면 그 칸만 뺀다.
 * 마이너 합계면 어느 단계 기록인지 붙인다(이름표가 그냥 '타율'이면 메이저 기록으로 읽힌다). 다만 판정이 이미 단계를 말하면
 * ('트리플A에서 보낸 시즌') 붙이지 않는다(같은 말 두 번 금지). 붙일 때는 첫 칸에 한 번만: '트리플A 85경기 · 평균보다 25% 아래 · 타율 .262'
 */
function statsOf(entry: MyPlayer, report: SeasonReport | null, pitcher: boolean): Stat[] {
  const totals = entry.seasonTotals;
  const main = totals ? ((report?.level === "MINORS" ? totals.minors : totals.mlb) ?? totals.mlb ?? totals.minors) : null;
  const plus = pitcher ? report?.eraPlus : report?.wrcPlus;
  const rate = main ? (pitcher ? main.era : main.avg) : null;
  const stats: Stat[] = [];
  if (main) stats.push({ kind: "games", label: pitcher ? "등판" : "경기", value: String(main.games), level: null });
  if (plus != null) {
    stats.push({
      kind: "plus",
      label: "",
      value: String(plus),
      level: null,
      words: leagueWords(plus, pitcher),
      said: `${pitcher ? "ERA+" : "wRC+"} ${plus}`,
    });
  }
  if (rate != null) {
    stats.push({ kind: "rate", label: pitcher ? "평균자책점" : "타율", value: pitcher ? formatEra(rate) : formatRate(rate), level: null });
  }
  // 숫자가 마이너 합계일 때 단계 이름: 서버 값(옛 api면 합계의 단계 약어로)
  const minorLevel = main && totals && main !== totals.mlb ? (report?.statLevelKo ?? levelKo(main.level)) : null;
  const verdictSaysLevel = report != null && (report.tier === "MINORS" || (minorLevel != null && report.label.includes(minorLevel)));
  if (minorLevel && !verdictSaysLevel && stats.length > 0) stats[0] = { ...stats[0], level: minorLevel };
  return stats;
}

/**
 * 자세히 맨 위 한 줄 흐름: 이유(서버가 전·후반 흐름을 wRC+로 쓴다, '6월까지 wRC+ 123 → 7월부터 76'), 없으면 한 줄 제목.
 * 예전 카드는 제목과 이유를 둘 다 써서 같은 말을 되풀이했다. 제목이 줄에 이미 있는 숫자를 되풀이하면 쓰지 않는다.
 * 견주는 글: '143경기'·'36등판', 'wRC+ 102'·'ERA+ 105', '.276'·'3.91'(이름표를 붙이거나 소수점이 있어 '7월'의 7 같은 다른 숫자와 헷갈리지 않는다)
 */
function flowOf(report: SeasonReport | null, stats: Stat[]): string | null {
  if (!report) return null;
  if (report.reason) return report.reason;
  const said = stats.map((s) => (s.kind === "games" ? `${s.value}${s.label}` : s.kind === "plus" ? (s.said ?? s.value) : s.value));
  return said.some((text) => report.headline.includes(text)) ? null : report.headline;
}

/** 가장 최근 기사(서버는 늦은 순이되 같은 언론사가 연달아 오지 않게 조금 섞어 보낸다) */
function latest(news: NewsHeadline[]): NewsHeadline | null {
  return news.reduce<NewsHeadline | null>((a, b) => (!a || b.publishedAt > a.publishedAt ? b : a), null);
}

/** 둘째 줄 '이번 겨울 11월 17일 기사 제목'. 줄 전체가 우리 기사 페이지 링크다(번호가 없는 옛 api면 원문을 새 탭으로) */
function NewsLine({ news }: { news: NewsHeadline }) {
  const day = kstDayKey(news.publishedAt);
  const body = (
    <>
      <span className="font-semibold text-muted">이번 겨울</span>{" "}
      {day && <span className="text-muted tabular-nums">{formatMonthDay(day)}</span>}{" "}
      <span className="group-hover:underline">{news.titleKo ?? news.title}</span>
    </>
  );
  // 누름 높이(이슈 #471): 글자 칸은 24px이고, 아래 감싸개 여백 8px까지 투명한 판(::before)을 깔아 32px. 다른 누름 칸은 덮지 않는다.
  // 터치 화면(손가락)에서만 44px로 넓힌다: 위로 줄 버튼의 빈 아래 여백 4px, 아래로 구분선 너머 다음 줄 버튼의 빈 윗여백(12px) 가운데 7px.
  // 두 버튼의 글자·사진은 덮지 않지만 그 빈 여백을 누르면 이 기사가 열린다. 마우스에서는 올렸을 때 밑줄이 엉뚱한 줄에 뜨고
  // PC에서 고른 줄의 회색 바탕 윗부분까지 덮게 되어(리뷰) 넓히지 않는다.
  // 말줄임 칸은 넘친 것을 잘라 판도 잘리므로, 판은 링크에 두고 말줄임은 안쪽 칸이 맡는다. 판이 이웃 버튼보다 위에 오도록 링크는 relative
  const className =
    "press-soft group relative block text-foreground before:absolute before:inset-x-0 before:top-0 before:-bottom-2 before:content-[''] pointer-coarse:before:-top-1 pointer-coarse:before:-bottom-4";
  if (news.id == null) {
    return (
      <a href={news.url} target="_blank" rel="noopener noreferrer" className={className}>
        <span className={`block ${SECOND_LINE}`}>
          {body}
          <span className="ml-1 text-muted">
            <ExternalLinkIcon />
            <span className="sr-only">(원문, 새 탭에서 열림)</span>
          </span>
        </span>
      </a>
    );
  }
  return (
    <Link href={`/news/${news.id}`} className={className}>
      <span className={`block ${SECOND_LINE}`}>{body}</span>
    </Link>
  );
}

/**
 * 이름 옆 상태: 점 + 글자(누를 수 없는 이름표라 알약 대신). FA는 보라 글자, 나머지는 본문 글자에 점만 신호색.
 * 한 줄로 묶지 않고, 글자 칸보다 길면 낱말 사이에서 줄을 바꾼다(본문이 keep-all이라 낱말 안에서는 끊지 않는다).
 * 묶어 두면 앱 큰 글씨 2배(375px, 글자 칸 195px)에서 '지명 할당(DFA) 12일째'(258px)가 카드 여백을 지나 화면 밖으로 나가
 * 페이지가 가로로 밀렸고, '키움 히어로즈 복귀'(207px)도 칸을 넘었다. 보통 크기 320px에서도 DFA(132px)가 글자 칸(112px)을 넘어
 * 작은 막대에 닿았다. 375px 이상 보통 크기에서는 가장 긴 상태도 글자 칸(167px)에 들어가 모양이 그대로다
 */
function StatusText({ status }: { status: CardStatus }) {
  const badge = statusBadge(status);
  if (!badge) return null;
  return (
    <span className={`text-label ${badge.tone === "fa" ? "text-fa-fg" : "text-foreground"}`}>
      <span aria-hidden className={`mr-1 inline-block size-[7px] rounded-full align-middle ${STATUS_DOT[badge.tone]}`} />
      {badge.text}
    </span>
  );
}

/** 자세히 맨 아래 글자 링크('전체 기사 보기'와 같은 진한 파랑 글자 + ›) */
function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="press inline-flex min-h-11 items-center gap-0.5 whitespace-nowrap text-label text-accent-ink hover:underline"
    >
      {children}
      <LinkArrow />
    </Link>
  );
}
