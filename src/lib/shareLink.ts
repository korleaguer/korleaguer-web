// 링크 하나를 공유한다. 앱 머리글 공유 단추(ShareButton)와 앱 밖 기사 페이지의 공유 단추(news/ArticleShare)가 함께 쓴다.

import { appHas, postToApp } from "@/lib/app";
import { toast } from "@/lib/toast";

/**
 * 링크를 공유한다. 누른 순간(사용자 동작) 안에서 불러야 기기 공유 창이 열린다.
 * - 공유를 아는 앱(features에 "share"): 앱이 기기 공유 창을 연다
 * - 손가락으로 쓰는 기기(휴대폰 브라우저, 옛 앱): 기기 공유 창(navigator.share)
 * - 그 밖(PC 브라우저 등): 주소를 복사하고 알림 띠로 알린다. PC 크롬·사파리에도 navigator.share가 있지만 운영체제 공유 창이
 *   떠서, 네이버·다음 뉴스 PC처럼 링크 복사로 끝낸다(이슈 #586). 복사하지 못해도 알린다(조용히 끝나면 눌렀는데 아무 일도
 *   없는 것처럼 보였다, 11-17 점검)
 */
export async function shareLink(url: string, title: string): Promise<void> {
  if (appHas("share")) {
    postToApp({ type: "share", url, title });
    return;
  }
  if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (error) {
      // 공유 창을 닫은 것(AbortError)은 할 일이 없다. 그 밖의 실패(막힘 등)는 링크 복사로 물러난다
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("링크를 복사했어요", { tone: "success" });
  } catch {
    toast("링크를 복사하지 못했어요", { tone: "error" });
  }
}

/** 지금 화면의 공유 제목: 문서 제목에서 ' · KOR Leaguer'를 뗀다(공유 카드에 사이트 이름이 따로 붙는다) */
export function pageShareTitle(): string {
  return document.title.replace(/ · KOR Leaguer$/, "");
}
