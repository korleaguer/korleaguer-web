import { expect, test, type Page } from "@playwright/test";
import { open, PAGES, withBigFont } from "./support";

// 휴대폰(375px)에서 가로로 넘치는 곳이 없는지 본다. 앱 큰 글씨(글자 2배, 웹이 따르는 최대)에서도 본다.
// 리뷰에서 되풀이된 지적(넘침·큰 글씨 깨짐)을 사람 눈 대신 잡는다(이슈 #623)

/** 화면 오른쪽 밖으로 나간 요소(가로 스크롤 칸 안의 것은 뺀다). 실패 메시지에 어디가 넘쳤는지 보이려고 몇 개만 고른다 */
async function overflowing(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const scrollsX = (el: Element) => {
      const style = getComputedStyle(el);
      return ["auto", "scroll", "hidden", "clip"].includes(style.overflowX);
    };
    const insideScroller = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (scrollsX(p)) return true;
      return false;
    };
    const label = (el: Element) => {
      const id = el.id ? `#${el.id}` : "";
      const cls = typeof el.className === "string" ? `.${el.className.trim().split(/\s+/).slice(0, 3).join(".")}` : "";
      const text = (el.textContent ?? "").trim().slice(0, 20);
      return `${el.tagName.toLowerCase()}${id}${cls} "${text}"`;
    };
    const out: string[] = [];
    for (const el of document.body.querySelectorAll("*")) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || rect.right <= width + 1) continue;
      if (getComputedStyle(el).visibility === "hidden" || insideScroller(el)) continue;
      out.push(`${label(el)} 오른쪽 끝 ${Math.round(rect.right)}px`);
      if (out.length >= 5) break;
    }
    return { scrollWidth: document.documentElement.scrollWidth, width, out };
  });
}

for (const path of PAGES) {
  test(`${path} 휴대폰 폭에서 가로로 넘치지 않는다`, async ({ page }) => {
    await open(page, path);
    const result = await overflowing(page);
    expect(result.out, `넘친 요소: ${result.out.join(", ")}`).toEqual([]);
    expect(result.scrollWidth).toBeLessThanOrEqual(result.width);
  });

  test(`${path} 앱 큰 글씨(2배)에서 가로로 넘치지 않는다`, async ({ page }) => {
    await withBigFont(page);
    await open(page, path);
    // 배율이 정말 먹었나(안 먹으면 이 시험은 보통 글씨를 다시 볼 뿐이다)
    await expect(page.locator("html")).toHaveCSS("font-size", "32px");
    const result = await overflowing(page);
    expect(result.out, `넘친 요소: ${result.out.join(", ")}`).toEqual([]);
    expect(result.scrollWidth).toBeLessThanOrEqual(result.width);
  });
}
