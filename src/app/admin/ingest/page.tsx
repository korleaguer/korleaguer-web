import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Section from "@/components/Section";
import MlbAskPanel from "@/components/admin/ingest/MlbAskPanel";
import PhotoPanel from "@/components/admin/ingest/PhotoPanel";
import RunActions from "@/components/admin/ingest/RunActions";
import RunHistory from "@/components/admin/ingest/RunHistory";
import ServerPanel from "@/components/admin/ingest/ServerPanel";
import { formatMoment, ReadFailed } from "@/components/admin/ingest/shared";
import { readAdminPhotos, readIngestRuns, readMlbAsks, readServerInfo } from "@/lib/adminIngest";

export const metadata: Metadata = { title: "수집·데이터 관리" };

/**
 * 수집·데이터 운영(korleaguer-server#529): 서버에 들어가지 않고 수집을 다시 돌리고, 사진을 다시 받고, 캐시를 비운다.
 * 관리자만 보는 화면이라 사용자 화면의 '관리자 화면처럼 보이지 않기'(UX-DIRECTION §3 피할 느낌)는 따르지 않는다.
 * 휴대폰은 한 줄로 쌓고, PC는 왼쪽(실행·기록)과 오른쪽(사진·표시·서버) 두 칸으로 둔다.
 */
export default async function AdminIngestPage() {
  const [runs, photos, asks, server] = await Promise.all([readIngestRuns(), readAdminPhotos(), readMlbAsks(), readServerInfo()]);
  if ([runs, photos, asks, server].some((read) => read.state === "denied")) notFound();

  const now = server.state === "ok" ? new Date(server.value.now) : new Date();
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1">
        <h1 className="text-display">수집·데이터</h1>
        <p className="text-caption text-muted tabular-nums">기준 {formatMoment(now.toISOString())}</p>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="grid gap-6">
          <Section title="수집 실행" id="ingest-run">
            {runs.state === "ok" ? (
              <RunActions
                running={runs.value.running}
                latestRunId={runs.value.runs[0]?.id ?? null}
                defaultSeason={usSeason(now)} defaultDate={usYesterday(now)} />
            ) : (
              <ReadFailed what="수집 상태" />
            )}
          </Section>
          <Section title="수집 기록" id="ingest-history">
            {runs.state === "ok" ? <RunHistory runs={runs.value.runs} /> : <ReadFailed what="수집 기록" />}
          </Section>
        </div>
        <div className="grid gap-6">
          <Section title="선수 사진" id="ingest-photos">
            {photos.state === "ok" ? <PhotoPanel photos={photos.value.photos} /> : <ReadFailed what="사진 상태" />}
          </Section>
          <Section title="MLB 물음 표시" id="ingest-asks">
            {asks.state === "ok" ? <MlbAskPanel asks={asks.value.asks} /> : <ReadFailed what="물음 표시" />}
          </Section>
          <Section title="서버" id="ingest-server">
            {server.state === "ok" ? <ServerPanel server={server.value} /> : <ReadFailed what="서버 정보" />}
          </Section>
        </div>
      </div>
    </div>
  );
}

/** 미국 동부 날짜 "2026-12-08" */
function usDate(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(at);
}

/** 다시 받을 경기 날짜 기본값: 미국 동부 어제(그날 경기가 다 끝난 날) */
function usYesterday(now: Date): string {
  return usDate(new Date(now.getTime() - 24 * 60 * 60 * 1000));
}

/** 다시 받을 시즌 기본값: 미국 동부 올해 */
function usSeason(now: Date): number {
  return Number(usDate(now).slice(0, 4));
}
