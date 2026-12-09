import { INGEST_KIND, INGEST_STATUS } from "@/lib/admin";
import type { IngestRunRow } from "@/lib/adminIngest";
import { formatCount } from "@/lib/format";
import FoldedList from "./FoldedList";
import { formatDuration, formatMoment } from "./shared";

/** 최근 수집 기록. 실패·막힘만 위기 빨강 글자로 둔다(대시보드와 같다). 전체는 창(PC는 옆 칸) */
export default function RunHistory({ runs }: { runs: IngestRunRow[] }) {
  if (runs.length === 0) return <p className="card px-4 py-4 text-meta text-muted">아직 수집 기록이 없어요</p>;
  return (
    <FoldedList
      stateKey="ingestRuns"
      items={runs.map((run) => ({ key: run.id, short: <RunRow run={run} clamp />, full: <RunRow run={run} /> }))}
      moreLabel={`전체 기록 ${formatCount(runs.length)}개 ›`}
      sheetTitle={`수집 기록 ${formatCount(runs.length)}개`}
    />
  );
}

/** "12월 9일(수) 01:00 · 정기 수집 · 성공" + "3분 5초 · 요청 120번" + 남긴 말 */
function RunRow({ run, clamp = false }: { run: IngestRunRow; clamp?: boolean }) {
  const failed = run.status === "FAILED" || run.status === "BLOCKED";
  const facts = [
    run.finishedAt ? formatDuration(run.startedAt, run.finishedAt) : null,
    run.requestsUsed !== null ? `요청 ${formatCount(run.requestsUsed)}번` : null,
  ].filter((fact) => fact !== null);
  return (
    <div className="py-2.5">
      <p className="text-meta tabular-nums">
        {formatMoment(run.startedAt)} · {INGEST_KIND[run.kind]} ·{" "}
        <span className={failed ? "font-semibold text-danger-fg" : run.status === "RUNNING" ? "font-semibold text-accent-ink" : undefined}>
          {INGEST_STATUS[run.status]}
        </span>
      </p>
      {facts.length > 0 && <p className="mt-0.5 text-caption text-muted tabular-nums">{facts.join(" · ")}</p>}
      {run.message && <p className={`mt-0.5 break-all text-caption text-muted ${clamp ? "line-clamp-2" : ""}`}>{run.message}</p>}
    </div>
  );
}
