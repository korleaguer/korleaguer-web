"use client"; // 누르면 기기 공유 창을 열거나 링크를 복사해야 해서 클라이언트 컴포넌트다.

import { pageShareTitle, shareLink } from "@/lib/shareLink";

/**
 * 기사 페이지 출처 줄 오른쪽의 공유 단추(이슈 #586). 네이버·다음 뉴스처럼 웹 기사에도 공유 그림을 둔다.
 * 휴대폰 브라우저는 기기 공유 창, PC는 링크 복사 + 알림 띠(shareLink). 앱 안에서는 머리글 공유 단추(ShareButton)가 같은 일을 해서
 * 숨긴다(한 화면에 공유 단추가 하나만 있게, 선수 페이지 PlayerShare와 같다).
 * 출처 줄 높이를 늘리지 않게 위아래를 당기고, 누름 영역은 44px로 넓힌다(tap-target)
 */
export default function ArticleShare() {
  return (
    <button
      type="button"
      aria-label="기사 공유하기"
      onClick={() => shareLink(window.location.href, pageShareTitle())}
      className="press tap-target -my-2 -mr-1.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground in-app:hidden"
    >
      {/* 그림은 선수 페이지 공유 단추와 같은 '위 화살표가 나오는 상자'. 큰 글씨에서 단추와 함께 커지게 rem으로 잡는다 */}
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-5">
        <path d="M12 14V3.5" />
        <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
        <path d="M8.5 10H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1.5" />
      </svg>
    </button>
  );
}
