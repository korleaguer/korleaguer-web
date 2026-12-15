import { expect, test, type Page } from "@playwright/test";
import { GAME_SHEET, open, openSheet, PAGES, withBigFont } from "./support";

// 작은 단추·링크는 보이는 크기를 두고 누르는 영역만 44px로 넓힌다(globals.css `.tap-target`). 넓힌 영역이 이웃 단추·링크와
// 겹치면 겹친 곳을 누를 때 뒤에 그려진 쪽이 눌려 다른 동작이 일어난다. 리뷰에서 되풀이된 지적(#472·#595·#599·#601)을
// 사람 눈 대신 잡는다(이슈 #630). 넓힌 영역이 이웃의 '보이는 상자'를 덮는 곳을 실제로 눌러 보고, 이 단추가 눌리면 실패다.
// 넓힌 영역끼리 단추 사이 빈틈에서만 겹치는 것(머리글 메뉴 칸 사이 등)은 보이는 단추를 누르면 제대로 눌려 넘긴다

/** 가로·세로 모두 이만큼(px) 넘게 겹치면 겹침이다 */
const OVERLAP = 0.5;

async function tapOverlaps(page: Page) {
  return page.evaluate((OVERLAP) => {
    const MIN = 44;
    const CLICKABLE = "a[href], button, input, select, textarea, summary, [role=button], [role=link], [role=tab], [tabindex]:not([tabindex='-1'])";
    const label = (el: Element) => {
      const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 16);
      return `${el.tagName.toLowerCase()} "${name}"`;
    };
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const s = getComputedStyle(el);
      return s.visibility !== "hidden" && s.pointerEvents !== "none";
    };
    /** 넓힌 누름 영역: 가운데를 두고 44px 이상으로 넓힌 상자(globals.css .tap-target::before와 같은 계산) */
    const area = (el: Element) => {
      const r = el.getBoundingClientRect();
      const w = Math.max(r.width, MIN) / 2;
      const h = Math.max(r.height, MIN) / 2;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return { left: x - w, right: x + w, top: y - h, bottom: y + h };
    };
    // 아래 창이 열려 있으면 창 안만 본다(창 밖은 눌리지 않는다)
    const root = document.querySelector("dialog[open]") ?? document;
    const targets = [...root.querySelectorAll(".tap-target")].filter(visible);
    const clickables = [...root.querySelectorAll(CLICKABLE)].filter(visible);
    const out: string[] = [];
    for (const t of targets) {
      for (const c of clickables) {
        // 자기 자신, 품은 것·품긴 것(같은 동작)은 뺀다
        if (c === t || c.contains(t) || t.contains(c)) continue;
        const overlap = () => {
          const a = area(t);
          const b = c.getBoundingClientRect();
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          return { w, h, x: Math.max(a.left, b.left) + w / 2, y: Math.max(a.top, b.top) + h / 2 };
        };
        if (overlap().w <= OVERLAP || overlap().h <= OVERLAP) continue;
        // 겹친 점을 화면 가운데로 가져와 실제로 눌러 본다. 뒤에 그려진 쪽이 이기므로 이웃이 넓힌 영역 위에 그려지거나 다른 것이
        // 덮고 있으면(영상 화면이 덮은 머리글 등) 문제없다. 가로로 훑는 줄 안이면 줄도 그 자리로 민다
        c.scrollIntoView({ block: "nearest", inline: "center" });
        scrollBy(0, overlap().y - innerHeight / 2);
        const { w, h, x, y } = overlap();
        const where = `${label(t)}의 넓힌 영역이 ${label(c)}를 ${Math.round(w)}×${Math.round(h)}px 덮음`;
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) {
          out.push(`${where}(화면에 가져오지 못해 눌러 보지 못함)`);
          continue;
        }
        const hit = document.elementFromPoint(x, y);
        if (hit && t.contains(hit) && !c.contains(hit)) out.push(where);
      }
    }
    return [...new Set(out)];
  }, OVERLAP);
}

async function check(
  page: Page,
  path: string,
  { bigFont = false, sheet }: { bigFont?: boolean; sheet?: { trigger: string; ready?: string } } = {},
) {
  if (bigFont) await withBigFont(page);
  await open(page, path);
  // 배율이 정말 먹었나(안 먹으면 보통 글씨를 다시 볼 뿐이다)
  if (bigFont) await expect(page.locator("html")).toHaveCSS("font-size", "32px");
  if (sheet) await openSheet(page, sheet.trigger, sheet.ready);
  const overlaps = await tapOverlaps(page);
  expect(overlaps, overlaps.join("\n")).toEqual([]);
}

test.use({ contextOptions: { reducedMotion: "reduce" } });

for (const path of PAGES) {
  test(`${path} 넓힌 누름 영역이 이웃 단추·링크와 겹치지 않는다`, ({ page }) => check(page, path));
  // 큰 글씨에서는 줄이 접혀 윗줄 알약과 아랫줄 링크가 가까워진다(#595)
  test(`${path} 앱 큰 글씨(2배)에서도 넓힌 누름 영역이 겹치지 않는다`, ({ page }) => check(page, path, { bigFont: true }));
}

test("홈 성적표 창 안의 넓힌 누름 영역이 겹치지 않는다", ({ page }) => check(page, "/", { sheet: { trigger: "[data-report-row]" } }));

// 타석 줄마다 붙은 작은 영상 단추(36px을 44px로 넓힘)가 이웃 줄과 가깝다
test("선수 경기 달력 창 안의 넓힌 누름 영역이 겹치지 않는다", ({ page }) => check(page, GAME_SHEET.path, { sheet: GAME_SHEET }));

test("선수 경기 달력 창: 앱 큰 글씨(2배)에서도 넓힌 누름 영역이 겹치지 않는다", ({ page }) =>
  check(page, GAME_SHEET.path, { bigFont: true, sheet: GAME_SHEET }));
