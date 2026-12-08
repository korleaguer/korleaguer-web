"use client"; // 번역을 고치는 창과 '더 보기'가 서버 함수를 불러서 클라이언트 컴포넌트다.

import { useRef, useState, type FormEvent } from "react";
import { MAX_TITLE_KO, type AdminTitle, type AdminTitles } from "@/lib/adminContentShared";
import { correct, loadMoreTitles } from "@/lib/actions/adminContent";
import { formatDate } from "@/lib/format";
import { useHistorySheet } from "@/lib/useHistorySheet";
import BottomSheet from "@/components/BottomSheet";
import LoadingDots from "@/components/LoadingDots";
import StateNotice, { stateActionClass } from "@/components/StateNotice";
import { fieldClass } from "./fields";
import { run } from "./run";

/**
 * 하이라이트 제목 번역 목록(늦게 옮긴 순). 줄을 누르면 고치는 창이 휴대폰은 아래, PC는 오른쪽 옆 칸으로 열린다.
 * 고친 번역은 수집이 다시 옮겨 덮어쓰지 않는다('고침' 표시). 검색어가 바뀌면 부르는 쪽이 key를 바꿔 새로 그린다.
 */
export default function HighlightTitles({ initial, q }: { initial: AdminTitles; q: string | null }) {
  const [titles, setTitles] = useState(initial.titles);
  const [next, setNext] = useState(initial.next);
  const [loading, setLoading] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminTitle | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const sheet = useHistorySheet("korleaguerAdminTitle", triggerRef);

  async function more() {
    if (next === null) return;
    setLoading(true);
    setMoreError(null);
    const result = await run(() => loadMoreTitles(q, next));
    setLoading(false);
    if (!result.ok) {
      setMoreError(result.message);
      return;
    }
    setTitles((list) => [...list, ...result.data.titles.filter((t) => !list.some((u) => u.id === t.id))]);
    setNext(result.data.next);
  }

  if (titles.length === 0) {
    return (
      <div className="mt-4">
        <StateNotice emoji="🔍" title="번역이 없습니다" detail={q ? "다른 글자로 찾아보세요." : undefined} />
      </div>
    );
  }

  return (
    <div className="mt-4">
      <ul className="card divide-y divide-line overflow-hidden">
        {titles.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={(e) => {
                triggerRef.current = e.currentTarget;
                setEditing(t);
                sheet.openSheet();
              }}
              className="press block w-full px-4 py-3 text-left hover:bg-surface-2"
            >
              <span className="block break-words text-body font-semibold">{t.titleKo}</span>
              <span className="mt-0.5 block break-words text-meta text-muted">{t.titleEn}</span>
              <span className="mt-0.5 block text-caption text-muted tabular-nums">
                {t.corrected ? <span className="font-semibold text-foreground">고침</span> : t.promptVersion}
                {t.createdAt && ` · ${formatDate(t.createdAt)}`}
              </span>
            </button>
          </li>
        ))}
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

      {sheet.open && editing && (
        <BottomSheet title="번역 고치기" onClose={sheet.close} side>
          <TitleEditor
            key={editing.id}
            title={editing}
            onSaved={(saved) => {
              setTitles((list) => list.map((t) => (t.id === saved.id ? saved : t)));
              setEditing(saved);
            }}
          />
        </BottomSheet>
      )}
    </div>
  );
}

function TitleEditor({ title, onSaved }: { title: AdminTitle; onSaved: (t: AdminTitle) => void }) {
  const [value, setValue] = useState(title.titleKo);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; alarm: boolean } | null>(null);
  const trimmed = value.trim();
  const invalid = trimmed === "" || trimmed.length > MAX_TITLE_KO;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (invalid) return;
    setBusy(true);
    setNotice(null);
    const result = await run(() => correct(title.id, trimmed));
    setBusy(false);
    if (result.ok) {
      onSaved(result.data);
      setNotice({ text: "고쳤습니다. 다시 번역해도 덮어쓰지 않습니다", alarm: false });
    } else {
      setNotice({ text: result.message, alarm: true });
    }
  }

  return (
    <form onSubmit={save} className="pb-4">
      <p className="text-meta text-muted">영어 제목</p>
      <p className="mt-0.5 break-words text-body">{title.titleEn}</p>
      <label className="mt-4 flex flex-col gap-1 text-meta text-muted">
        한국어 번역
        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          rows={3}
          className={`${fieldClass} h-auto py-2`}
        />
      </label>
      <p className={`mt-1 text-right text-caption tabular-nums ${trimmed.length > MAX_TITLE_KO ? "text-danger-fg" : "text-muted"}`}>
        {trimmed.length} / {MAX_TITLE_KO}
      </p>
      <div className="mt-3 flex items-center gap-3">
        <button type="submit" aria-busy={busy} disabled={busy || invalid || trimmed === title.titleKo} className={stateActionClass}>
          <LoadingDots loading={busy}>저장</LoadingDots>
        </button>
        <p role="status" className={`text-meta ${notice?.alarm ? "text-danger-fg" : "text-muted"}`}>
          {notice?.text}
        </p>
      </div>
    </form>
  );
}
