import type { ReactNode } from "react";
import Chevron from "@/components/Chevron";
import SheetOpener from "@/components/SheetOpener";

/**
 * 선수 페이지 아래쪽 한 줄 카드 '제목 · 오른쪽 흐린 값 ›'(사용자 12-13 시안 '추천대로', 이슈 #564). 누르면 아래 창(640px 이상은
 * 가운데 창)에 그 칸을 통째로 연다: 'MLB 타자 중에서 · 종합 상위 60%', '시즌별 기록 · 2024–2026'. 두 선수 비교 줄(CompareEntry)과
 * 같은 높이·모양이다. children이 없으면(창에 보일 것이 없음) 누를 수 없는 같은 모양 줄이다
 */
export default function SheetRow({
  title,
  value,
  stateKey,
  children,
}: {
  title: string;
  value: string;
  stateKey: string;
  children?: ReactNode;
}) {
  const inner = (
    <>
      <span className="shrink-0 text-button">{title}</span>
      <span className="ml-auto min-w-0 text-right text-caption text-muted tabular-nums">{value}</span>
    </>
  );
  if (!children) {
    return <p className="card flex min-h-14 flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5">{inner}</p>;
  }
  return (
    <SheetOpener
      stateKey={stateKey}
      sheetTitle={title}
      className="card press-soft flex min-h-14 w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5 text-left"
      label={
        <>
          {inner}
          <Chevron />
        </>
      }
    >
      {children}
    </SheetOpener>
  );
}
