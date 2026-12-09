"use client"; // 확인 창을 열고, 수집 실행 서버 함수를 부르고, 도는 동안 화면을 다시 받아서 클라이언트 컴포넌트다.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import BottomSheet from "@/components/BottomSheet";
import { startIngestAction } from "@/lib/actions/adminIngest";
import type { StartKind } from "@/lib/adminIngest";
import { callAction } from "@/lib/callAction";
import { toast } from "@/lib/toast";
import { useHistorySheet } from "@/lib/useHistorySheet";
import { ConfirmBody, rowButton } from "./shared";

/** 실행 버튼 하나 */
interface Job {
  kind: StartKind;
  name: string;
  /** 확인 창에 보일 것 */
  points: (param: string) => string[];
}

const JOBS: Job[] = [
  {
    kind: "catch-up",
    name: "정기 수집 지금 돌리기",
    points: () => ["정기 수집과 같은 따라잡기를 지금 한 번 해요", "밀린 날짜와 최근 경기를 받아요"],
  },
  {
    kind: "players",
    name: "선수 명단 다시 받기",
    points: () => ["명단 선수의 프로필·지금 팀·단계·이동 기록을 다시 받아요", "오늘 이미 받았어도 다시 받아요"],
  },
  {
    kind: "games",
    name: "날짜별 경기 다시 받기",
    points: (date) => [`${date}(미국 날짜)와 그 전날 경기를 다시 받아요`, "받은 기록은 지금 값을 덮어써요"],
  },
  {
    kind: "season",
    name: "시즌 다시 받기",
    points: (season) => [`명단 선수 전원의 ${season} 시즌을 다시 받아요`, "MLB에 요청을 많이 보내 몇 분 걸려요", "받은 기록은 지금 값을 덮어써요"],
  },
];

/** 도는 수집이 끝났는지 몇 초마다 다시 볼지 */
const POLL_MS = 5000;
/** 걸고 나서 새 기록이 안 보여도 이만큼은 계속 본다(걸기와 기록 남기기 사이 틈. 잠금을 놓쳐 기록 없이 끝난 경우의 끝) */
const GRACE_MS = 10_000;

/**
 * 수집 실행 버튼 4개. 누르면 확인 창, 확인하면 api가 뒤에서 수집을 돌린다. 도는 동안(running)은 버튼을 막고 5초마다 화면을
 * 다시 받아 끝나면 기록에 보인다. 이미 도는 수집이 있으면 api가 409로 막는다.
 */
export default function RunActions({
  running,
  latestRunId,
  defaultSeason,
  defaultDate,
}: {
  running: boolean;
  /** 수집 기록 맨 위 줄 번호(없으면 null). 건 뒤 이 값이 바뀌고 도는 중이 아니면 건 수집이 끝난 것이다 */
  latestRunId: number | null;
  defaultSeason: number;
  defaultDate: string;
}) {
  const router = useRouter();
  const triggerRef = useRef<HTMLElement | null>(null);
  const { open, openSheet, close } = useHistorySheet("ingestConfirm", triggerRef);
  const [job, setJob] = useState<Job | null>(null);
  const [season, setSeason] = useState(String(defaultSeason));
  const [date, setDate] = useState(defaultDate);
  const [busy, setBusy] = useState(false);
  /** 건 시각과 그때 기록 맨 위 줄 번호 */
  const [started, setStarted] = useState<{ at: number; runId: number | null } | null>(null);

  // 건 뒤 새 기록이 생겼고 도는 중이 아니면 끝났다. 짧은 수집(선수 명단은 몇 초)이 끝나도 '거는 중'이 남지 않게 바로 본다
  const pending = started !== null && !running && latestRunId === started.runId;
  const watching = running || pending;
  useEffect(() => {
    if (!watching) return;
    const timer = setInterval(() => {
      if (pending && started !== null && Date.now() - started.at > GRACE_MS) {
        setStarted(null);
        return;
      }
      router.refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [watching, pending, started, router]);

  const seasonValid = /^\d{4}$/.test(season) && Number(season) >= 2000 && Number(season) <= 2100;
  const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const paramOf = (kind: StartKind) => (kind === "season" ? season : kind === "games" ? date : "");

  async function start() {
    if (!job) return;
    setBusy(true);
    const result = await callAction(() => startIngestAction(job.kind, paramOf(job.kind) || undefined));
    setBusy(false);
    const outcome = result.ok ? result.value : "failed";
    if (outcome === "started") {
      close();
      setStarted({ at: Date.now(), runId: latestRunId });
      toast(`${job.name}를 시작했어요`, { tone: "success" });
      router.refresh();
    } else if (outcome === "running") {
      close();
      toast("이미 도는 수집이 있어요. 끝난 뒤 다시 해 주세요", { tone: "error" });
      router.refresh();
    } else if (outcome === "invalid") {
      toast("시즌이나 날짜가 맞지 않아요", { tone: "error" });
    } else {
      // 옛 배포(stale)만 새로 열어야 낫고, 연결 끊김·서버 오류는 다시 하면 된다
      toast(!result.ok && result.failure === "stale" ? "시작하지 못했어요. 페이지를 새로 열어 주세요" : "시작하지 못했어요. 잠시 뒤 다시 해 주세요", {
        tone: "error",
      });
    }
  }

  const blocked = watching;
  return (
    <div className="card px-4 py-2">
      {blocked && (
        <p role="status" className="flex items-center gap-2 border-b border-line py-3 text-summary">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-accent motion-safe:animate-pulse" />
          {running ? "수집이 도는 중이에요. 끝나면 기록에 보여요" : "수집을 거는 중이에요"}
        </p>
      )}
      <ul className="divide-y divide-line">
        {JOBS.map((item) => {
          const invalid = (item.kind === "season" && !seasonValid) || (item.kind === "games" && !dateValid);
          return (
            <li key={item.kind} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              {/* 시즌·날짜를 받는 줄은 이름을 위 줄에 두고 입력 칸과 버튼을 아래 줄에 둔다(좁은 화면에서 이름이 글자마다 꺾였다) */}
              <span className={`min-w-0 flex-1 text-summary ${item.kind === "season" || item.kind === "games" ? "basis-full" : ""}`}>
                {item.name}
              </span>
              {item.kind === "season" && (
                <label className="flex flex-1 items-center gap-1.5 text-meta text-muted">
                  시즌
                  <input
                    type="number"
                    inputMode="numeric"
                    min={2000}
                    max={2100}
                    value={season}
                    onChange={(e) => setSeason(e.target.value)}
                    aria-invalid={!seasonValid}
                    className="h-11 w-[5.5rem] rounded-lg border border-line bg-surface px-2.5 text-reading text-foreground tabular-nums"
                  />
                </label>
              )}
              {item.kind === "games" && (
                <label className="flex flex-1 items-center gap-1.5 text-meta text-muted">
                  미국 날짜
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    aria-invalid={!dateValid}
                    className="h-11 rounded-lg border border-line bg-surface px-2.5 text-reading text-foreground tabular-nums"
                  />
                </label>
              )}
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`${item.name} 실행`}
                disabled={blocked || invalid}
                onClick={(e) => {
                  triggerRef.current = e.currentTarget;
                  setJob(item);
                  openSheet();
                }}
                className={rowButton}
              >
                실행
              </button>
            </li>
          );
        })}
      </ul>
      {open && job && (
        <BottomSheet title={`${job.name}를 시작할까요?`} onClose={close} widthClassName="sm:max-w-sm">
          <ConfirmBody points={job.points(paramOf(job.kind))} confirmLabel="시작" busy={busy} onCancel={close} onConfirm={start} />
        </BottomSheet>
      )}
    </div>
  );
}
