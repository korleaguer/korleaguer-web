"use client"; // 숨기기·다시 요약·거론 구단 지우기 버튼이 서버 함수를 불러서 클라이언트 컴포넌트다.

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { MOVE_KIND, RESUMMARY_OUTCOME, type AdminArticle } from "@/lib/adminContentShared";
import { hide, removeDestination, resummarize, unhide } from "@/lib/actions/adminContent";
import { formatDate, formatTime } from "@/lib/format";
import LoadingDots from "@/components/LoadingDots";
import { stateActionClass } from "@/components/StateNotice";
import ConfirmButton from "./ConfirmButton";
import { run } from "./run";

type Busy = "hide" | "unhide" | "resummarize" | `destination:${number}` | null;

/**
 * 기사 하나의 자세한 내용과 관리자 버튼. 휴대폰은 아래 창, PC는 목록 옆 칸에 놓인다(ArticleBrowser).
 * 버튼을 누르면 api가 돌려준 기사로 바로 바꿔 보인다(onChange). 숨기기·거론 구단 지우기는 확인 창을 거친다.
 */
export default function ArticleDetail({ article, onChange }: { article: AdminArticle; onChange: (a: AdminArticle) => void }) {
  const [busy, setBusy] = useState<Busy>(null);
  const [notice, setNotice] = useState<{ text: string; alarm: boolean } | null>(null);

  async function act(kind: Exclude<Busy, null>, action: () => Promise<{ ok: true; data: AdminArticle } | { ok: false; message: string }>, done: string) {
    setBusy(kind);
    setNotice(null);
    const result = await action();
    setBusy(null);
    if (result.ok) {
      onChange(result.data);
      setNotice({ text: done, alarm: false });
    } else {
      setNotice({ text: result.message, alarm: true });
    }
  }

  async function redo() {
    setBusy("resummarize");
    setNotice(null);
    const result = await run(() => resummarize(article.id));
    setBusy(null);
    if (!result.ok) {
      setNotice({ text: result.message, alarm: true });
      return;
    }
    const { outcome, reason, article: updated } = result.data;
    onChange(updated);
    setNotice({ text: reason ? `${RESUMMARY_OUTCOME[outcome]}: ${reason}` : RESUMMARY_OUTCOME[outcome], alarm: outcome !== "DONE" });
  }

  const shownTitle = article.titleKo ?? article.title;
  const anyBusy = busy !== null;
  return (
    <div className="pb-4">
      <h3 className="text-heading break-words">{shownTitle}</h3>
      {article.titleKo && <p className="mt-1 break-words text-meta text-muted">{article.title}</p>}
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-meta">
        <a href={article.url} target="_blank" rel="noreferrer" className="tap-target text-accent-ink underline underline-offset-2">
          원문 열기
        </a>
        {!article.hiddenAt && article.activePublisher && (
          <Link href={`/news/${article.id}`} className="tap-target text-accent-ink underline underline-offset-2">
            우리 기사 페이지
          </Link>
        )}
      </p>

      <dl className="mt-4 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-meta">
        <Row label="선수">{article.subject}</Row>
        <Row label="언론사">
          {article.publisher}
          {!article.activePublisher && <span className="text-muted"> · 지금 수집 안 함</span>}
        </Row>
        <Row label="기사 날짜">{moment(article.publishedAt)}</Row>
        <Row label="받은 시각">{moment(article.fetchedAt)}</Row>
        <Row label="요약">
          {article.enrichedAt ? `${moment(article.enrichedAt)} · ${article.summaryModel ?? "모델 모름"}` : "없음"}
        </Row>
        <Row label="요약 실패">
          <span className={article.summaryGivenUp ? "text-danger-fg" : undefined}>
            {article.enrichAttempts}번{article.summaryGivenUp ? " · 포기" : ""}
          </span>
        </Row>
        <Row label="주제 판정">{article.offTopic === null ? "아직 안 봄" : article.offTopic ? "선수와 관계없음" : "관계있음"}</Row>
        <Row label="이적 종류">{article.moveKind ? (MOVE_KIND[article.moveKind] ?? article.moveKind) : "없음"}</Row>
        {article.hiddenAt && (
          <Row label="숨김">
            <span className="text-danger-fg">{moment(article.hiddenAt)}</span>
          </Row>
        )}
      </dl>

      <h4 className="mt-5 text-label">AI 요약</h4>
      {article.summary ? (
        <p className="mt-1 whitespace-pre-line break-words text-body">{article.summary}</p>
      ) : (
        <p className="mt-1 text-body text-muted">요약이 없습니다.</p>
      )}

      <h4 className="mt-5 text-label">거론 구단</h4>
      {article.destinations.length === 0 ? (
        <p className="mt-1 text-meta text-muted">없음</p>
      ) : (
        <ul className="mt-1 divide-y divide-line">
          {article.destinations.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-1.5">
              <span className="text-body">
                <span className="font-semibold">{d.team}</span>
                <span className="text-meta text-muted"> · {d.stance === "LINKED" ? "거론" : "가능성 낮음"}</span>
              </span>
              <ConfirmButton
                question={`${d.team} 거론을 지울까요?`}
                detail="이 기사에서만 지웁니다. 기사를 다시 요약하면 다시 붙을 수 있습니다."
                confirmLabel="지우기"
                busy={busy === `destination:${d.id}`}
                disabled={anyBusy}
                onConfirm={() => act(`destination:${d.id}`, () => run(() => removeDestination(d.id)), `${d.team} 거론을 지웠습니다`)}
              >
                지우기
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" aria-busy={busy === "resummarize"} disabled={anyBusy} onClick={redo} className={stateActionClass}>
          <LoadingDots loading={busy === "resummarize"}>AI 요약 다시 만들기</LoadingDots>
        </button>
        {article.hiddenAt ? (
          <button
            type="button"
            aria-busy={busy === "unhide"}
            disabled={anyBusy}
            onClick={() => act("unhide", () => run(() => unhide(article.id)), "되살렸습니다. 화면에 다시 보입니다")}
            className={stateActionClass}
          >
            <LoadingDots loading={busy === "unhide"}>되살리기</LoadingDots>
          </button>
        ) : (
          <ConfirmButton
            question="이 기사를 숨길까요?"
            detail="홈·선수·뉴스·기사 페이지 어디에도 보이지 않습니다. 언제든 되살릴 수 있습니다."
            confirmLabel="숨기기"
            busy={busy === "hide"}
            disabled={anyBusy}
            onConfirm={() => act("hide", () => run(() => hide(article.id)), "숨겼습니다")}
            className={`${stateActionClass} text-danger-fg`}
          >
            숨기기
          </ConfirmButton>
        )}
      </div>
      <p role="status" className={`mt-3 min-h-5 text-meta ${notice?.alarm ? "text-danger-fg" : "text-muted"}`}>
        {notice?.text}
      </p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words tabular-nums">{children}</dd>
    </>
  );
}

function moment(value: string): string {
  return `${formatDate(value)} ${formatTime(value)}`;
}
