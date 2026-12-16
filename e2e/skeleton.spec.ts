import { devices, expect, test, type Page } from "@playwright/test";
import { open, PAGES } from "./support";

// 로딩 뼈대(PageSkeleton)에서 실제 화면으로 바뀔 때 첫 카드가 튀지 않는지 본다(이슈 #630). 뼈대가 실제 모양과 달라
// 내용이 올 때 화면이 밀린다는 지적이 되풀이됐다(#574·#596). 휴대폰 첫 화면(812px)에서 보이는 첫 카드의 위·아래 끝이
// 뼈대와 실제가 8px 넘게 다르면 실패한다. 화면 아래로 이어지는 부분은 튀어도 보이지 않으니 화면 끝에서 자른다.
// 뼈대는 서버가 처음 보내는 HTML(미리 그린 껍데기)에 늘 들어 있고 내용이 오면 스크립트가 바꿔 끼운다. 그래서 스크립트를 끄고
// 열면 뼈대가 그대로 남아 시간에 기대지 않고 잴 수 있다. 실제 화면은 스크립트를 켜고 연다

/** 이만큼(px)까지는 튀어도 넘긴다 */
const JUMP = 8;
const VIEWPORT = { width: 375, height: 812 };

// 영상(/videos)은 카드가 없는 화면이고, /players는 첫 선수(/players/1)로 옮겨 가는 화면이라 /players/1이 대신 본다
const SKELETON_PAGES = PAGES.filter((p) => p !== "/videos" && p !== "/players");

/**
 * 지금 뼈대가 실제와 달라 걸리는 화면(얼림). 후속 이슈에서 뼈대를 고치고 여기서 뺀다. 얼린 화면도 뼈대와 실제 카드가 있는지는
 * 그대로 보고, 튐은 아직 8px을 넘는지 본다. 고쳐서 8px 안이 되면 시험이 실패하니 그때 이 목록에서 지운다. 새 화면은 더하지 않는다
 */
const FROZEN: Record<string, string> = {
  "/": "#631 맨 위가 이적 소식 카드인데 뼈대는 옛 포스팅 카드(아래 끝 75px)",
  "/players/1": "#631 첫 카드 아래 끝 12px",
  "/records": "#631 첫 카드 아래 끝 127px",
  "/moves": "#631 첫 카드 위 끝 46px",
  "/moves/1": "#631 첫 카드가 첫 화면 끝까지 이어지는데 뼈대는 255px",
  "/my": "#631 첫 카드 위 끝 21px",
};

/** 첫 화면 안에서 보이는 첫 카드의 위·아래 끝(문서 기준 px). 아래 끝은 첫 화면 끝에서 자른다 */
async function firstCard(page: Page) {
  return page.evaluate((height) => {
    const card = [...document.querySelectorAll("main .card")].find((c) => {
      const r = c.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (!card) return null;
    const r = card.getBoundingClientRect();
    const top = r.top + scrollY;
    // 첫 화면 밖에서 시작하면 보이는 높이는 0이다
    const bottom = Math.max(top, Math.min(top + r.height, height));
    return { top: Math.round(top), bottom: Math.round(bottom), skeleton: !!card.closest("[role=status]") };
  }, VIEWPORT.height);
}

test.use({ contextOptions: { reducedMotion: "reduce" } });

for (const path of SKELETON_PAGES) {
  test(`${path} 뼈대에서 실제 화면으로 바뀔 때 첫 카드가 ${JUMP}px 넘게 튀지 않는다`, async ({ page, browser, baseURL }) => {
    // 내 선수 화면은 고른 선수가 있는 모습을 본다(없으면 뼈대와 다른 '선수 고르기' 목록이 나온다)
    const cookies = path === "/my" ? [{ name: "kl_my", value: "1.2.3.4.5.6", url: baseURL! }] : [];

    const still = await browser.newContext({
      ...devices["iPhone 13"],
      viewport: VIEWPORT,
      javaScriptEnabled: false,
      reducedMotion: "reduce",
      baseURL,
    });
    await still.addCookies(cookies);
    const skeletonPage = await still.newPage();
    await open(skeletonPage, path);
    const skeleton = await firstCard(skeletonPage);
    await still.close();

    await page.context().addCookies(cookies);
    await open(page, path);
    const real = await firstCard(page);

    expect(skeleton?.skeleton, "스크립트를 끈 화면에 뼈대 카드가 없다").toBe(true);
    expect(real?.skeleton, "실제 화면에 카드가 없다").toBe(false);
    const jump = Math.max(Math.abs(real!.top - skeleton!.top), Math.abs(real!.bottom - skeleton!.bottom));
    const message = `뼈대 ${skeleton!.top}~${skeleton!.bottom}px → 실제 ${real!.top}~${real!.bottom}px`;
    if (FROZEN[path]) {
      expect(jump, `얼려 둔 화면이 이제 ${JUMP}px 안이다. FROZEN에서 빼세요: ${message}`).toBeGreaterThan(JUMP);
      return;
    }
    expect(jump, `첫 카드가 튐: ${message}`).toBeLessThanOrEqual(JUMP);
  });
}
