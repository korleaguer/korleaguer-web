import type { RefObject } from "react";
import { formatClock } from "@/lib/format";
import type { SlideVideo } from "./VideoSlide";

/**
 * 이어 보는 장의 위쪽 구간 줄(이슈 #693): 영상마다 한 칸, 파랑 = 우리 선수 장면, 흰색 = 경기 하이라이트. 지금 칸은 재생만큼 찬다
 * (Player가 progressRef로 바로 고친다). 묶음 이름을 누르면 그 묶음 처음으로 건너뛴다. 칸 너비는 영상 길이에 맞추되 이름이 들어갈 폭은 지킨다
 */
export default function ReelBar({
  parts,
  part,
  progressRef,
  onPick,
}: {
  parts: SlideVideo[];
  part: number;
  progressRef: RefObject<HTMLSpanElement | null>;
  onPick: (part: number) => void;
}) {
  const scenes = parts.filter((p) => !p.recap).length;
  const groups = [
    { label: `${parts[0].game.nameKo} 장면`, start: 0, end: scenes, fill: "bg-blue-400" },
    { label: "경기 하이라이트", start: scenes, end: parts.length, fill: "bg-white" },
  ].filter((g) => g.end > g.start);
  return (
    <div role="group" aria-label="이어 보는 영상" className="absolute inset-x-3 top-15 z-10 flex gap-1">
      {groups.map((g) => {
        const group = parts.slice(g.start, g.end);
        const sec = group.reduce((sum, p) => sum + (p.highlight.durationSec ?? 0), 0);
        const on = part >= g.start && part < g.end;
        return (
          <button
            key={g.label}
            type="button"
            aria-current={on ? "true" : undefined}
            onClick={() => onPick(g.start)}
            style={{ flexGrow: Math.max(1, sec) }}
            className="min-h-11 min-w-22 basis-0 pt-1 text-left text-caption font-semibold text-neutral-200 [text-shadow:0_1px_4px_rgb(0_0_0/0.9)] aria-[current]:font-bold aria-[current]:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span aria-hidden className="mb-1.5 flex gap-1">
              {group.map((p, i) => {
                const index = g.start + i;
                const state = index < part ? "done" : index === part ? "now" : "next";
                return (
                  <span
                    // 상태가 바뀌면 새로 그린다. 지금 칸은 Player가 막대 길이를 바로 고쳐서, 그대로 두면 지나간 길이가 남는다
                    key={`${index}-${state}`}
                    style={{ flexGrow: Math.max(1, p.highlight.durationSec ?? 1) }}
                    className="h-1 basis-0 overflow-hidden rounded-full bg-white/35 shadow-[0_0_2px_rgb(0_0_0/0.5)]"
                  >
                    <span
                      ref={state === "now" ? progressRef : undefined}
                      style={{ transform: `scaleX(${state === "done" ? 1 : 0})` }}
                      className={`block h-full origin-left ${g.fill}`}
                    />
                  </span>
                );
              })}
            </span>
            {g.label}
            {group[0].recap && sec > 0 && <span className="tabular-nums">{` ${formatClock(sec)}`}</span>}
          </button>
        );
      })}
    </div>
  );
}
