import { expect, test, type Page } from "@playwright/test";
import { GAME_SHEET, open, openSheet, PAGES, withBigFont } from "./support";

// 앱 큰 글씨(2배) + 휴대폰 375px에서 카드·아래 창 안 글자가 그 밖으로 나가거나 이웃 글자와 겹치지 않는지 본다(이슈 #630).
// 가로 넘침(layout.spec)은 화면 밖만 보지만, 카드가 overflow-hidden이면 카드 안에서 잘려 화면은 넘치지 않는다(#602).
// 리뷰에서 되풀이된 지적(#554·#593·#602)을 사람 눈 대신 잡는다. 두 줄로 접히는 것은 괜찮다.
// 글자 상자는 요소가 아니라 글자 자체(Range)로 잰다. 요소 폭은 글자보다 넓거나 좁을 수 있어서다. 말줄임처럼 카드 안에서
// 일부러 자르는 글자는 보이는 만큼만 잰다

/** 글자를 담는 틀: 카드와 아래 창 판(dialog는 화면 전체 배경이라 그 안 판). 안쪽 틀의 글자는 그 틀이 따로 본다 */
const BOX = ".card, dialog[open] > div";
/** 이만큼(px)은 글꼴 둥글림으로 보고 넘긴다 */
const SLACK = 1;
/** 두 글자 상자가 가로·세로 모두 이만큼(px) 넘게 겹치면 겹침이다. 획이 살짝 닿는 것(이음 글꼴·좁은 자간)은 넘긴다 */
const OVERLAP = 2;

async function textProblems(page: Page) {
  return page.evaluate(
    ({ BOX, SLACK, OVERLAP }) => {
      type Rect = { left: number; right: number; top: number; bottom: number };
      type Box = { el: Element; rects: Rect[] };
      const label = (el: Element) => {
        const cls = typeof el.className === "string" ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}` : "";
        const text = [...el.childNodes]
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.textContent)
          .join("")
          .trim()
          .slice(0, 16);
        return `${el.tagName.toLowerCase()}${cls} "${text}"`;
      };
      // 숨긴 글자와 낭독기 전용 글자(sr-only)는 뺀다
      const hidden = (el: Element, card: Element) => {
        for (let p: Element | null = el; p && p !== card.parentElement; p = p.parentElement) {
          const s = getComputedStyle(p);
          if (s.visibility === "hidden" || s.opacity === "0") return true;
          if (s.clipPath !== "none" || (s.clip !== "auto" && s.clip !== "")) return true;
        }
        return false;
      };
      // 카드 안에서 일부러 자르는 상자는 그 상자까지만 보인다: 말줄임·줄 수 제한은 양쪽, 스크롤 상자는 스크롤하려고 연 쪽만.
      // 세로로 스크롤하는 창 몸통(overflow-y-auto)도 CSS 규칙상 가로가 auto로 계산되어, 계산값만 보면 가로 넘침을 감춘다. 그래서 스크롤 축은
      // 클래스(overflow-x-auto 등)로 정한다. 그 밖의 잘라 내는 상자(카드 자신, 둥근 모서리 감싸개 등)가 잘라 버리는 글자는 넘침이라(#602)
      // 자르지 않는다
      const clipAxes = (p: Element) => {
        const s = getComputedStyle(p);
        if (s.textOverflow === "ellipsis" || (s.webkitLineClamp !== "" && s.webkitLineClamp !== "none")) return { x: true, y: true };
        const cls = typeof p.className === "string" ? p.className.split(/\s+/) : [];
        const scrolls = (v: string) => ["auto", "scroll"].includes(v);
        return {
          x: scrolls(s.overflowX) && cls.some((c) => /^overflow-(x-)?(auto|scroll)$/.test(c)),
          y: scrolls(s.overflowY) && cls.some((c) => /^overflow-(y-)?(auto|scroll)$/.test(c)),
        };
      };
      const visibleArea = (el: Element, card: Element): Rect => {
        let area: Rect = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
        for (let p: Element | null = el; p && p !== card; p = p.parentElement) {
          const { x, y } = clipAxes(p);
          if (!x && !y) continue;
          const r = p.getBoundingClientRect();
          area = {
            left: x ? Math.max(area.left, r.left) : area.left,
            right: x ? Math.min(area.right, r.right) : area.right,
            top: y ? Math.max(area.top, r.top) : area.top,
            bottom: y ? Math.min(area.bottom, r.bottom) : area.bottom,
          };
        }
        return area;
      };
      const out: string[] = [];
      for (const card of document.querySelectorAll(BOX)) {
        const c = card.getBoundingClientRect();
        if (c.width === 0 || c.height === 0) continue;
        const boxes: Box[] = [];
        for (const el of card.querySelectorAll("*")) {
          if (el.closest(BOX) !== card) continue;
          const texts = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
          if (texts.length === 0 || hidden(el, card)) continue;
          const area = visibleArea(el, card);
          const rects = texts
            .flatMap((n) => {
              const range = document.createRange();
              range.selectNodeContents(n);
              return [...range.getClientRects()];
            })
            .map((r) => ({
              left: Math.max(r.left, area.left),
              right: Math.min(r.right, area.right),
              top: Math.max(r.top, area.top),
              bottom: Math.min(r.bottom, area.bottom),
            }))
            .filter((r) => r.right > r.left && r.bottom > r.top);
          if (rects.length) boxes.push({ el, rects });
        }
        for (const { el, rects } of boxes) {
          const r = {
            left: Math.min(...rects.map((x) => x.left)),
            right: Math.max(...rects.map((x) => x.right)),
            top: Math.min(...rects.map((x) => x.top)),
            bottom: Math.max(...rects.map((x) => x.bottom)),
          };
          const off = Math.max(c.left - r.left, r.right - c.right, c.top - r.top, r.bottom - c.bottom);
          if (off > SLACK) out.push(`${label(el)} ${card.matches(".card") ? "카드" : "창"} 밖으로 ${Math.round(off)}px`);
        }
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++)
            for (const a of boxes[i].rects)
              for (const b of boxes[j].rects) {
                const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                if (w > OVERLAP && h > OVERLAP)
                  out.push(`${label(boxes[i].el)} ↔ ${label(boxes[j].el)} ${Math.round(w)}×${Math.round(h)}px 겹침`);
              }
      }
      return [...new Set(out)];
    },
    { BOX, SLACK, OVERLAP },
  );
}

test.use({ contextOptions: { reducedMotion: "reduce" } });

async function check(page: Page, path: string, sheet?: { trigger: string; ready?: string }) {
  await withBigFont(page);
  await open(page, path);
  await expect(page.locator("html")).toHaveCSS("font-size", "32px");
  if (!sheet) {
    const problems = await textProblems(page);
    expect(problems, problems.join("\n")).toEqual([]);
    return;
  }
  await openSheet(page, sheet.trigger, sheet.ready);
  // 창 몸통은 세로로 스크롤하고, 보이는 칸 밖 글자는 잘라 잰다. 큰 글씨에서는 창이 화면 서너 배로 길어지니 몸통을 한 칸씩
  // 끝까지 내리며 칸마다 잰다
  const body = page.locator("dialog[open] .overflow-y-auto").first();
  const { height, total } = await body.evaluate((b) => ({ height: b.clientHeight, total: b.scrollHeight }));
  const problems = new Set<string>();
  for (let top = 0; ; top += height) {
    await body.evaluate((b, t) => (b.scrollTop = t), top);
    for (const p of await textProblems(page)) problems.add(p);
    if (top + height >= total) break;
  }
  expect([...problems], [...problems].join("\n")).toEqual([]);
}

// 영상(/videos)은 카드 없이 영상 위에 글자를 겹쳐 두는 화면이라 뺀다
for (const path of PAGES.filter((p) => p !== "/videos")) {
  test(`${path} 앱 큰 글씨(2배)에서 카드 안 글자가 넘치거나 겹치지 않는다`, ({ page }) => check(page, path));
}

test("홈 성적표 창: 앱 큰 글씨(2배)에서 글자가 넘치거나 겹치지 않는다", ({ page }) =>
  check(page, "/", { trigger: "[data-report-row]" }));

test("선수 경기 달력 창: 앱 큰 글씨(2배)에서 글자가 넘치거나 겹치지 않는다", ({ page }) => check(page, GAME_SHEET.path, GAME_SHEET));
