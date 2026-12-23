"use client"; // 창이 열린 채 이 화면으로 왔는지 보고, 잠깐 뺐다 보이는 일을 브라우저에서 해서 클라이언트 컴포넌트다.

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { topModal } from "@/lib/useModalDialog";

/** 영상 칸 오른쪽에 목록을 두는 폭(Tailwind lg, 1024px). 이보다 좁으면 영상 칸이 머리글까지 화면 전체를 덮는다 */
export const WIDE_QUERY = "(min-width: 64rem)";

/**
 * 이 칸이 없는 화면을 아직 그리지 못했으면 true. 불러오는 동안의 칸이 두 프레임을 채우기 전에 영상 화면의 칸으로 바뀌면,
 * 그때는 앞 화면의 창이 이미 닫혀 있어 새 칸은 알 수 없다. 이 값을 보고 이어서 기다린다
 */
let waiting = false;

/**
 * 영상 메뉴의 바깥 칸. 휴대폰은 화면 전체, PC는 머리글 아래를 덮는다. 영상 화면(VideoFeed)과 불러오는 동안(FeedSkeleton)이 같이 쓴다.
 *
 * 창(경기 기록, 홈 '최근 폼')이 열린 채 뒤로 가기나 창 안 링크로 이 화면에 오면 아이폰 사파리가 화면 위아래 띠(시계 줄·주소 막대)를
 * 앞 화면의 밝은 회색으로 둔다(이슈 #644). 띠 색은 화면을 덮은 칸을 보고 고르는데, 창이 끼면 새로 덮은 칸을 다시 보지 않는다.
 * 이 칸이 없는 화면을 한 번 그린 뒤 보이면 다시 고른다(iOS 27.2 실측). 첫 프레임은 그 화면이 그려지기 전에 불리므로 두 번째 프레임에
 * 보인다. 앞 화면의 창은 useEffect 정리에서 닫혀(useModalDialog) 이때는 아직 열려 있다.
 */
export default function FeedFrame({ children, skeleton = false }: { children: ReactNode; skeleton?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frame = ref.current;
    if (!frame || !(waiting || topModal()) || window.matchMedia(WIDE_QUERY).matches) return;
    // style.display는 Next가 화면을 숨길 때 쓰므로 hidden 속성으로 뺀다
    frame.hidden = true;
    waiting = true;
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => {
        frame.hidden = false;
        waiting = false;
      });
    });
    return () => {
      cancelAnimationFrame(id);
      frame.hidden = false;
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden={skeleton || undefined}
      className="fixed inset-0 z-50 flex justify-center bg-black lg:top-14 lg:z-30 lg:bg-neutral-950"
    >
      {children}
    </div>
  );
}
