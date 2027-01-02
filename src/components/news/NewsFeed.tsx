"use client"; // '기사 더 보기'로 받은 기사를 이어 붙여야 해서 클라이언트 컴포넌트다.

import { useEffect, useRef, useState, useTransition } from "react";
import type { NewsListItem } from "@/lib/api";
import { loadMoreNews } from "@/lib/actions/news";
import { callAction, type ActionFailure } from "@/lib/callAction";
import { formatDate, kstDayKey, kstPrevDayKey } from "@/lib/format";
import { newsHref } from "@/lib/news";
import { renewDays } from "@/lib/newsTopics";
import { isNewArticle, type SeenMap } from "@/lib/newsSeen";
import LoadingDots from "@/components/LoadingDots";
import { useReload } from "@/components/ReloadButton";
import NewsDay, { FlatNewsDay } from "@/components/news/NewsDay";

/**
 * 뉴스 탭 기사 목록. 서버가 그린 첫 쪽(20줄쯤) 아래 '기사 더 보기'를 누르면 다음 쪽을 받아 이어 붙인다.
 * 목록 맨 아래라 펼쳐도 밀려 내려가는 내용이 없다(홈 카드의 '더 보기'를 이 탭으로 옮긴 까닭, 이슈 #206).
 * 저절로 이어 받지 않는다(끝없이 이어지면 아래 안내 글에 닿을 수 없다).
 * 날짜별로 묶어 머리줄(오늘·어제·11월 13일(금))을 두고, 줄에는 시각만 둔다(이슈 #214, 다음 스포츠의 날짜별 보기 참고).
 * 하루 안에서는 같은 이야기 기사를 카드 하나로 묶는다(NewsDay, 이슈 #698). 검색어나 이야기로 거른 목록은 묶지 않는다.
 *
 * @param player 거른 선수(전체면 null). 다음 쪽도 같은 선수로 받는다
 * @param photos 선수 이름 → 사진. 기사 사진이 없거나 안 뜨면 그 선수 사진을 대신 보인다
 * @param seen   이 화면을 열 때의 '본 때'(선수별). 그 뒤 나온 기사 줄 왼쪽에 파란 점을 찍는다. 이어 받은 쪽도 같은 값으로 본다
 *               (화면을 연 뒤 본 때가 바뀌어도 이 화면에서는 처음 값을 쓴다)
 * @param query  검색어(없으면 null). 다음 쪽도 같은 말로 받고, 제목에서 굵게 보인다
 * @param story  고른 이야기 이름(없으면 null). 다음 쪽도 같은 이야기로 받는다. 제목에 그 이름이 그대로 나오지 않아 굵게 하지 않는다
 */
export default function NewsFeed({
  items: first,
  next: firstNext,
  player,
  photos,
  seen = null,
  query = null,
  story = null,
}: {
  items: NewsListItem[];
  next: string | null;
  player: string | null;
  photos: Record<string, string | null>;
  query?: string | null;
  story?: string | null;
  seen?: SeenMap | null;
}) {
  // 보이는 줄 전부(첫 쪽 + 이어 받은 쪽). 앱에 돌아와 화면을 다시 받으면(router.refresh) 첫 쪽이 새로 오는데,
  // 새 기사가 맨 위에 붙어도 받아 둔 쪽을 버리지 않고 합친다(키를 바꿔 처음부터 그리면 읽던 아래 목록이 사라진다)
  // 검색어나 이야기로 거른 목록은 묶지 않고, 쪽이 하루 가운데서 끝날 수 있다
  const grouped = query === null && story === null;
  const renew = grouped ? renewDays : merge;
  const listKey = newsHref(player, query, story);
  const [kept] = useState(() => keptFor(listKey, first));
  const [rows, setRows] = useState(() => (kept ? renew(first, kept.rows) : first));
  const [firstSeen, setFirstSeen] = useState(first);
  if (first !== firstSeen) {
    setFirstSeen(first);
    setRows((shown) => renew(first, shown));
  }
  // 본 때는 이 목록을 처음 그릴 때 값으로 고정한다. 보고 있는 동안 NewsSeenMarker가 쿠키를 바꾸고, 앱에 돌아와 화면을
  // 다시 받으면(router.refresh) 새 값이 오는데, 그대로 쓰면 보던 줄의 새 기사 점이 한꺼번에 꺼진다
  const [seenAtOpen] = useState(seen);
  const [next, setNext] = useState(kept ? kept.next : firstNext);
  // 마지막으로 받지 못한 까닭. stale(이 화면이 옛 배포)이면 다시 해도 같아서 같은 버튼이 '다시 불러오기'(페이지를 새로 받기)가 된다
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [reloading, reload] = useReload();
  const [pending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  // '기사 더 보기'로 받은 기사는 버튼 위(앞)에 붙는다. 포커스가 버튼에 남으면 키보드·화면 낭독기는 다음으로 가면서 새 기사를
  // 건너뛰었고(전수조사), 마지막 쪽이면 버튼이 사라져 문서 처음으로 돌아갔다. 그래서 받을 때마다 새로 붙은 첫 기사로 옮긴다
  // (ShowMore가 펼친 뒤 첫 링크로 옮기는 것과 같은 규칙). 그 기사를 적어 두고 다음 그림 뒤에 옮긴다.
  // undefined는 옮길 일이 없다는 뜻이고, null은 받은 기사가 모두 이미 보이던 것이라는 뜻이다
  const focusAfterLoad = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const added = focusAfterLoad.current;
    if (added === undefined) return;
    focusAfterLoad.current = undefined;
    const list = listRef.current;
    const day = byDay(rows).find((d) => d.items.some((n) => newsKey(n) === added));
    const section = day && list?.querySelector(`[aria-labelledby="news-day-${day.date}"]`);
    // 새 날짜가 붙었으면 그날 맨 위 링크로 간다(첫 기사가 '그 밖의 소식'이면 그 위에 주제 카드가 있다). 보이던 날짜에 이어
    // 붙었으면 그 줄로, 그 줄이 주제 카드 안에 들어가 보이지 않으면 그날 맨 위로 간다.
    // 새로 붙은 줄이 없으면(받은 기사가 모두 이미 보이던 것이면) 버튼이 남았으면 포커스도 버튼에 그대로 두고, 마지막 쪽이라
    // 버튼이 사라졌으면 마지막 줄로. 주제 카드의 PC용 제목은 휴대폰에서 숨어 있어 포커스를 받지 못하므로 보이는 줄만 고른다
    const newRow =
      day && newsKey(day.items[0]) !== added
        ? section?.querySelector<HTMLElement>(`[data-news="${CSS.escape(added ?? "")}"] > a`)
        : null;
    const lastRow = () =>
      [...(list?.querySelectorAll<HTMLElement>("li > a") ?? [])].filter((a) => a.getClientRects().length > 0).at(-1);
    const row = section ? (newRow ?? section.querySelector<HTMLElement>("a")) : moreRef.current ? null : lastRow();
    if (!row) return;
    // 화면은 그 줄이 다 보일 만큼만 옮긴다(이미 다 보이면 그대로). 버튼이 화면 아래 끝에 있었으면 새 첫 기사가 화면 밑으로
    // 잘려 포커스가 어디로 갔는지 보이지 않았다. 스크롤을 포커스에 맡기면 브라우저에 따라 그 줄을 화면 가운데까지 끌어올려
    // 읽던 자리가 크게 튄다. 부드럽게 굴리지 않고 바로 옮긴다(ShowMore와 같다). 움직이는 장면이 없어 동작 줄이기 설정과 상관없다
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "nearest" });
  }, [rows]);

  function load() {
    if (!next || pending) return;
    startTransition(async () => {
      // 서버까지 닿지 못하면(연결 끊김) 서버 함수가 오류를 던진다. 그대로 두면 화면 전체가 오류 화면으로 바뀌어서 값으로 받고
      // (callAction), api 실패와 같이 '기사를 더 불러오지 못했어요' + '다시 시도'로 둔다(전수조사 L324와 같은 단계적 저하)
      const called = await callAction(() => loadMoreNews(player, next, query, story));
      if (!called.ok || !called.value.ok) {
        setFailure(called.ok ? "failed" : called.failure);
        return;
      }
      const result = called.value;
      setFailure(null);
      // 마우스로 누른 사파리처럼 버튼에 포커스가 없었으면 옮기지 않는다(그동안 다른 곳으로 옮겼어도 그대로 둔다)
      const focusNew = document.activeElement === moreRef.current;
      setRows((shown) => {
        // 새로 붙는 첫 기사는 받은 쪽을 붙일 때 정한다. 받는 사이 앱 복귀 새로 고침이 목록을 바꿨을 수 있다(리뷰 지적)
        const all = merge(shown, result.items);
        if (focusNew) focusAfterLoad.current = all.length > shown.length ? newsKey(all[shown.length]) : null;
        return all;
      });
      setNext(result.next);
    });
  }

  // 전체 보기에서는 줄마다 누구 기사인지 붙인다(같은 기사가 여러 선수에 걸리면 '김혜성·김하성'). 한 선수만 보면 붙이지 않는다.
  // 기사 사진이 없을 때 대신 보일 선수 사진: 거른 선수의 기사면 그 선수, 아니면 첫 선수
  const items = rows.map((n) => ({
    ...n,
    who: player ? null : n.who.join("·") || null,
    playerPhotoUrl: photos[player && n.who.includes(player) ? player : (n.who[0] ?? "")] ?? null,
    isNew: isNewArticle(seenAtOpen, player ? [player] : n.who, n.publishedAt),
  }));

  return (
    // 줄 링크에 아래 스크롤 여백: 포커스를 옮겨 보이게 할 때 포커스 테두리(2px + 띄움 2px)까지 화면 안에 들어오게
    <div ref={listRef} className="space-y-4 [&_a]:scroll-mb-2">
      {byDay(items).map((day) => (
        <section key={day.date} aria-labelledby={`news-day-${day.date}`}>
          {/* 오늘·어제는 보는 때에 따라 달라서 서버와 브라우저가 자정 근처에 다르게 그릴 수 있다 */}
          <h2 id={`news-day-${day.date}`} className="mb-1.5 px-1 text-label text-muted" suppressHydrationWarning>
            {day.label}
          </h2>
          {grouped ? (
            <NewsDay
              items={day.items}
              player={player}
              onOpenTopic={() => {
                keptList = { key: listKey, rows, next };
              }}
            />
          ) : (
            <FlatNewsDay items={day.items} highlight={query} />
          )}
        </section>
      ))}
      {failure && (
        <p role="alert" className="text-center text-meta text-muted">
          {failure === "stale" ? "새 버전이 나와 기사를 더 불러오지 못했어요" : "기사를 더 불러오지 못했어요"}
        </p>
      )}
      {/* 옛 배포면 버튼을 바꿔 끼우지 않고 같은 버튼의 할 일만 바꾼다(바꿔 끼우면 누른 버튼에 있던 포커스가 사라진다) */}
      {next && (
        <button
          ref={moreRef}
          type="button"
          onClick={failure === "stale" ? reload : load}
          aria-busy={pending || reloading}
          className="card press-soft flex min-h-12 w-full cursor-pointer items-center justify-center gap-1 text-label text-accent-ink"
        >
          <LoadingDots loading={pending || reloading}>
            {failure === "stale" ? "다시 불러오기" : failure ? "다시 시도" : "기사 더 보기"}
          </LoadingDots>
          {(pending || reloading) && <span className="sr-only"> 불러오는 중</span>}
        </button>
      )}
    </div>
  );
}

/**
 * 주제 카드를 누를 때 보이던 목록. 이야기로 거른 화면으로 가면 이 목록은 사라져서, 적어 두지 않으면 뒤로 왔을 때 첫 쪽만 남고
 * 더 보기로 받은 날짜의 카드와 보던 자리를 잃는다(이슈 #698). 누를 때만 쓰므로 서버에서는 늘 비어 있다
 */
let keptList: { key: string; rows: NewsListItem[]; next: string | null } | null = null;

/** 적어 둔 것이 이 목록이고 새로 받은 첫 쪽과 이어지면 그것. 그 사이 기사가 많이 나와 겹치는 줄이 없으면 가운데가 비므로 쓰지 않는다 */
function keptFor(key: string, first: NewsListItem[]) {
  if (keptList?.key !== key) return null;
  const shown = new Set(keptList.rows.map(newsKey));
  return first.some((n) => shown.has(newsKey(n))) ? keptList : null;
}

/** 하루치 기사 묶음 */
interface Day<T> {
  /** 한국 날짜 "2026-11-15" */
  date: string;
  /** 머리줄: 오늘·어제·"11월 13일(금)" */
  label: string;
  items: T[];
}

/**
 * 기사를 한국 날짜별로 묶는다(서버가 준 늦은 순 그대로). 날짜는 서버가 줄을 세운 날짜(day)를 쓴다. 같은 기사 묶음의 대표가 늦게
 * 실린 사본이면 publishedAt은 다음 날일 수 있는데, 쪽은 day로 나뉘어 publishedAt으로 묶으면 하루 건수가 어긋난다(이슈 #698)
 */
function byDay<T extends { day: string }>(items: T[]): Day<T>[] {
  const today = kstDayKey(new Date());
  const yesterday = today ? kstPrevDayKey(today) : null;
  const days = new Map<string, Day<T>>();
  for (const item of items) {
    const date = item.day;
    const same = days.get(date);
    if (same) {
      same.items.push(item);
      continue;
    }
    const label = date === today ? "오늘" : date === yesterday ? "어제" : formatDate(`${date}T12:00:00+09:00`);
    days.set(date, { date, label, items: [item] });
  }
  return [...days.values()];
}

/** 기사 한 건을 가리키는 값(기사 번호, 없으면 주소) */
function newsKey(n: { id: number | null; url: string }): string {
  return String(n.id ?? n.url);
}

/**
 * a 다음에 a에 없는 b의 줄을 잇는다(순서는 서버가 준 그대로, 같은 기사는 a 쪽 값). 이어 받은 쪽은 커서가 있어 겹치지 않고,
 * 새로 받은 첫 쪽(a)은 받아 둔 목록(b)보다 늦은 기사만 새로 더한다
 */
function merge(a: NewsListItem[], b: NewsListItem[]): NewsListItem[] {
  const seen = new Set(a.map((n) => n.id ?? n.url));
  return [...a, ...b.filter((n) => !seen.has(n.id ?? n.url))];
}
