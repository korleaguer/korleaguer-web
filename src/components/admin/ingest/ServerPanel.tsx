import type { ReactNode } from "react";
import type { ServerInfo } from "@/lib/adminIngest";
import { SCHEDULE_NAME } from "@/lib/adminIngestLabels";
import CacheClear from "./CacheClear";
import { formatMoment } from "./shared";

/** 서버 커밋·켜진 시각·데이터 모드와 주기 작업의 다음 실행. 맨 아래 캐시 비우기 */
export default function ServerPanel({ server }: { server: ServerInfo }) {
  return (
    <div className="card px-4 py-4">
      <dl className="grid gap-y-2 text-meta">
        <Row label="커밋">{server.commit ? <Commit sha={server.commit} /> : <span className="text-muted">없음</span>}</Row>
        <Row label="켜진 시각">{formatMoment(server.startedAt)}</Row>
        <Row label="데이터">
          {server.dataMode === "mlb" ? "MLB 실데이터" : <span className="font-semibold text-danger-fg">샘플 데이터</span>}
        </Row>
      </dl>
      <h3 className="mt-4 text-label">주기 작업</h3>
      <ul className="mt-1 divide-y divide-line">
        {server.schedules.map((schedule) => (
          <li key={schedule.name} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-meta">
            <span>{SCHEDULE_NAME[schedule.name]}</span>
            <span className="tabular-nums text-muted">
              {!schedule.enabled ? "꺼짐" : schedule.nextRunAt ? `다음 ${formatMoment(schedule.nextRunAt)}` : "때 없음"}
              <span className="ml-1.5 font-mono text-caption">{schedule.cron}</span>
            </span>
          </li>
        ))}
      </ul>
      <CacheClear />
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-3">
      <dt className="w-20 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 tabular-nums">{children}</dd>
    </div>
  );
}

/** 커밋 해시면 서버 저장소의 그 커밋으로 잇는다(로컬은 'local') */
function Commit({ sha }: { sha: string }) {
  if (!/^[0-9a-f]{7,40}$/.test(sha)) return <span>{sha}</span>;
  return (
    <a
      href={`https://github.com/korleaguer/korleaguer-server/commit/${sha}`}
      className="font-semibold text-accent-ink underline-offset-2 hover:underline"
    >
      {sha.slice(0, 7)}
    </a>
  );
}
