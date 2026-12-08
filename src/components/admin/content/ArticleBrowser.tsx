"use client"; // 고른 기사를 옆 칸·아래 창에 보이고 '더 보기'로 이어 받아서 클라이언트 컴포넌트다.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AdminArticle, AdminArticles, ArticleFilter } from "@/lib/adminContentShared";
import { loadMoreArticles } from "@/lib/actions/adminContent";
import { formatDate, formatTime } from "@/lib/format";
import { useHistorySheet } from "@/lib/useHistorySheet";
import BottomSheet from "@/components/BottomSheet";
import LoadingDots from "@/components/LoadingDots";
import StateNotice, { stateActionClass } from "@/components/StateNotice";
import ArticleDetail from "./ArticleDetail";
import { run } from "./run";

/** 옆 칸을 두는 폭(Tailwind lg, 1024px). 성적표 화면(SeasonReportRows)과 같다 */
const WIDE_QUERY = "(min-width: 64rem)";
const subscribeWide = (onChange: () => void) => {
  const media = window.matchMedia(WIDE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
const getWide = () => window.matchMedia(WIDE_QUERY).matches;
// 서버는 폭을 몰라 넓은 쪽으로 그린다. 옆 칸은 CSS로도 lg 미만에서 숨긴다
const getWideOnServer = () => true;

/**
 * 관리자 기사 목록(늦게 받은 순). 줄을 누르면 휴대폰은 아래 창, PC는 오른쪽 칸에 자세한 내용과 버튼이 보인다
 * (UX-DIRECTION §3 밀도: 그 자리에서 펼치지 않는다). PC 오른쪽 칸은 비워 두지 않고 처음엔 맨 위 기사를 보인다.
 * 거르기가 바뀌면 부르는 쪽이 key를 바꿔 새로 그린다.
 */
export default function ArticleBrowser({ initial, filter }: { initial: AdminArticles; filter: ArticleFilter }) {
  const [items, setItems] = useState(initial.articles);
  const [next, setNext] = useState(initial.next);
  const [loading, setLoading] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [pickedId, setPickedId] = useState<number | null>(initial.articles[0]?.id ?? null);
  const wide = useSyncExternalStore(subscribeWide, getWide, getWideOnServer);
  const triggerRef = useRef<HTMLElement | null>(null);
  const sheet = useHistorySheet("korleaguerAdminArticle", triggerRef);
  const picked = items.find((a) => a.id === pickedId) ?? null;
  // 휴대폰 창을 연 채 PC 폭이 되면 창은 옆 칸으로 바뀌니 창이 넣은 주소 기록을 걷는다
  const { open: sheetOpen, close: closeSheet } = sheet;
  useEffect(() => {
    if (wide && sheetOpen) closeSheet();
  }, [wide, sheetOpen, closeSheet]);

  function replace(updated: AdminArticle) {
    setItems((list) => list.map((a) => (a.id === updated.id ? updated : a)));
  }

  async function more() {
    if (next === null) return;
    setLoading(true);
    setMoreError(null);
    const result = await run(() => loadMoreArticles(filter, next));
    setLoading(false);
    if (!result.ok) {
      setMoreError(result.message);
      return;
    }
    setItems((list) => [...list, ...result.data.articles.filter((a) => !list.some((b) => b.id === a.id))]);
    setNext(result.data.next);
  }

  if (items.length === 0) {
    return <StateNotice emoji="📭" title="기사가 없습니다" detail="거르기를 바꿔 보세요." />;
  }

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-6">
      <div className="min-w-0">
        <ul className="card divide-y divide-line overflow-hidden">
          {items.map((a) => {
            const current = wide && a.id === picked?.id;
            return (
              <li key={a.id}>
                <button
                  type="button"
                  aria-current={current ? "true" : undefined}
                  onClick={(e) => {
                    setPickedId(a.id);
                    if (!wide) {
                      triggerRef.current = e.currentTarget;
                      sheet.openSheet();
                    }
                  }}
                  className={`press block w-full px-4 py-3 text-left ${current ? "bg-accent-soft/60" : "hover:bg-surface-2"}`}
                >
                  <span className={`line-clamp-2 break-words text-body ${current ? "font-bold" : "font-semibold"}`}>
                    {a.titleKo ?? a.title}
                  </span>
                  <span className="mt-0.5 block text-meta text-muted tabular-nums">
                    {a.subject} · {a.publisher} · {formatDate(a.fetchedAt)} {formatTime(a.fetchedAt)}
                  </span>
                  <States article={a} />
                </button>
              </li>
            );
          })}
        </ul>
        {next !== null && (
          <div className="mt-3 flex flex-col items-center gap-2">
            <button type="button" aria-busy={loading} disabled={loading} onClick={more} className={stateActionClass}>
              <LoadingDots loading={loading}>더 보기</LoadingDots>
            </button>
            {moreError && (
              <p role="alert" className="text-meta text-danger-fg">
                {moreError}
              </p>
            )}
          </div>
        )}
      </div>

      {/* PC 오른쪽 칸: 목록을 내려도 보이게 붙여 둔다 */}
      <aside aria-label="고른 기사" className="hidden lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
        {wide && picked && (
          <div className="card px-4 pt-4">
            <ArticleDetail key={picked.id} article={picked} onChange={replace} />
          </div>
        )}
      </aside>

      {!wide && sheet.open && picked && (
        <BottomSheet title="기사" onClose={sheet.close}>
          <ArticleDetail key={picked.id} article={picked} onChange={replace} />
        </BottomSheet>
      )}
    </div>
  );
}

/** 손볼 일이 있는 기사의 상태 한 줄. 없으면 그리지 않는다 */
function States({ article }: { article: AdminArticle }) {
  const marks: { text: string; alarm: boolean }[] = [];
  if (article.hiddenAt) marks.push({ text: "숨김", alarm: true });
  if (article.summaryGivenUp) marks.push({ text: "요약 포기", alarm: true });
  else if (!article.summary) marks.push({ text: "요약 없음", alarm: false });
  if (article.offTopic) marks.push({ text: "선수와 관계없음", alarm: false });
  if (!article.activePublisher) marks.push({ text: "수집 안 하는 언론사", alarm: false });
  if (article.destinations.length > 0) marks.push({ text: `거론 구단 ${article.destinations.length}`, alarm: false });
  if (marks.length === 0) return null;
  return (
    <span className="mt-0.5 block text-caption">
      {marks.map((m, i) => (
        <span key={m.text} className={m.alarm ? "font-semibold text-danger-fg" : "text-muted"}>
          {i > 0 && <span className="text-muted"> · </span>}
          {m.text}
        </span>
      ))}
    </span>
  );
}
