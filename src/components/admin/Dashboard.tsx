import type { ReactNode } from "react";
import { INGEST_KIND, INGEST_STATUS, type AdminDashboard, type IngestRun } from "@/lib/admin";
import { formatCount, formatDate, formatTime } from "@/lib/format";
import Section from "@/components/Section";

/**
 * 관리자 대시보드(korleaguer-server#526). 서비스 상태를 한눈에 보는 숫자만 둔다. 모두 api가 DB에서 센 사실이고, 받지 못한 값은
 * '없음'이다(UX-DIRECTION §2 사실). 관리자만 보는 화면이라 사용자 화면의 '관리자 화면처럼 보이지 않기'(§3 피할 느낌)는 따르지 않는다.
 * 실패·막힘처럼 손봐야 하는 것만 위기 빨강 글자로 둔다.
 */
export default function Dashboard({ dashboard }: { dashboard: AdminDashboard }) {
  const { members, ingest, news, photos } = dashboard;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1">
        <h1 className="text-display">대시보드</h1>
        <p className="text-caption text-muted tabular-nums">기준 {formatMoment(dashboard.generatedAt)}</p>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <Section title="회원" id="admin-members">
          <div className="card px-4 py-4">
            <Stats>
              <Stat label="회원" value={formatCount(members.total)} />
              <Stat label="최근 7일 가입" value={formatCount(members.joinedLast7Days)} />
              <Stat label="로그인 세션" value={formatCount(members.loggedInSessions)} />
            </Stats>
            <p className="mt-3 text-meta text-muted tabular-nums">
              카카오 {formatCount(members.kakao)} · 구글 {formatCount(members.google)}
            </p>
          </div>
        </Section>

        <Section title="기사" id="admin-news">
          <div className="card px-4 py-4">
            <Stats>
              <Stat label="최근 24시간 기사" value={formatCount(news.fetchedLast24h)} />
              <Stat label="AI 요약 포기" value={formatCount(news.summaryFailedLast24h)} alarm={news.summaryFailedLast24h > 0} />
            </Stats>
          </div>
        </Section>

        <Section title="MLB 기록 수집" id="admin-ingest">
          <div className="card px-4 py-4">
            <dl className="grid gap-y-2 text-meta">
              <Row label="마지막 수집">{ingest.latest ? <RunLine run={ingest.latest} /> : <None />}</Row>
              <Row label="마지막 성공">{ingest.lastSuccessAt ? formatMoment(ingest.lastSuccessAt) : <None />}</Row>
            </dl>
            <h3 className="mt-4 text-label">최근 7일 실패</h3>
            {ingest.recentFailures.length === 0 ? (
              <p className="mt-1 text-meta text-muted">없음</p>
            ) : (
              <ul className="mt-1 divide-y divide-line">
                {ingest.recentFailures.map((run) => (
                  <li key={`${run.startedAt}-${run.kind}`} className="py-2 text-meta">
                    <RunLine run={run} />
                    {run.message && <p className="mt-0.5 break-all text-caption text-muted">{run.message}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Section>

        <Section title="사진·서버" id="admin-server">
          <div className="card px-4 py-4">
            <Stats>
              <Stat label="못 받은 사진" value={formatCount(photos.missing)} alarm={photos.missing > 0} />
              <Stat label="받을 사진" value={formatCount(photos.expected)} />
            </Stats>
            <dl className="mt-3 grid gap-y-2 text-meta">
              <Row label="서버 커밋">{dashboard.commit ? <Commit sha={dashboard.commit} /> : <None />}</Row>
            </dl>
          </div>
        </Section>
      </div>

      <div className="mt-6">
        <Section title="최근 관리자 작업" id="admin-actions">
          <div className="card px-4 py-2">
            {dashboard.recentAdminActions.length === 0 ? (
              <p className="py-2 text-meta text-muted">아직 없어요</p>
            ) : (
              <ul className="divide-y divide-line">
                {dashboard.recentAdminActions.map((action, index) => (
                  // 같은 시각·같은 주소 작업이 둘일 수 있고 기록 번호는 응답에 없다. 늘 늦은 순 다섯 개라 순서로 구분한다
                  <li key={index} className="py-2.5">
                    <p className="text-summary">{action.detail ?? `${action.method} ${action.path}`}</p>
                    <p className="mt-0.5 break-all text-caption text-muted tabular-nums">
                      {formatMoment(action.at)} · 계정 {action.accountId} · {action.method} {action.path} ·{" "}
                      <span className={action.status >= 400 ? "font-semibold text-danger-fg" : undefined}>{action.status}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Section>
      </div>
    </div>
  );
}

/** "12월 9일(수) 01:05"(한국 시간) */
function formatMoment(value: string): string {
  return `${formatDate(value)} ${formatTime(value)}`;
}

function Stats({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-3 gap-3">{children}</dl>;
}

function Stat({ label, value, alarm = false }: { label: string; value: string; alarm?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className={`mt-0.5 text-stat tabular-nums ${alarm ? "text-danger-fg" : ""}`}>{value}</dd>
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

/** 수집 한 번: "12월 9일(수) 01:00 · 정기 수집 · 성공" */
function RunLine({ run }: { run: IngestRun }) {
  const failed = run.status === "FAILED" || run.status === "BLOCKED";
  return (
    <span className="tabular-nums">
      {formatMoment(run.startedAt)} · {INGEST_KIND[run.kind]} ·{" "}
      <span className={failed ? "font-semibold text-danger-fg" : undefined}>{INGEST_STATUS[run.status]}</span>
    </span>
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

function None() {
  return <span className="text-muted">없음</span>;
}
