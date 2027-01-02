import { devices, test, type Page } from "@playwright/test";
import { open } from "./support";

// 임시 측정(#631 작업용, 병합 전에 지운다): 뼈대와 실제 화면의 첫 카드 주변 상자 크기를 찍는다
const VIEWPORT = { width: 375, height: 812 };
const PATHS = ["/", "/players/1", "/records", "/moves", "/moves/1", "/my"];

async function dump(page: Page) {
  return page.evaluate(() => {
    const card = [...document.querySelectorAll("main .card")].find((c) => {
      const r = c.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (!card) return "no card";
    const out: string[] = [];
    const desc = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cls = (el.getAttribute("class") ?? "").slice(0, 70);
      const text = (el.children.length === 0 ? (el.textContent ?? "").trim().slice(0, 30) : "");
      return `${el.tagName.toLowerCase()} [${cls}] top=${Math.round((r.top + scrollY) * 10) / 10} h=${Math.round(r.height * 10) / 10} ${text}`;
    };
    // 카드까지 올라가는 길(형제 포함)
    let el: Element | null = card;
    const chain: Element[] = [];
    while (el && el.tagName !== "MAIN") {
      chain.push(el);
      el = el.parentElement;
    }
    for (const a of chain.reverse()) {
      out.push("UP " + desc(a));
      for (const s of a.parentElement ? [...a.parentElement.children] : []) if (s !== a) out.push("   sib " + desc(s));
    }
    const walk = (e: Element, depth: number) => {
      out.push(" ".repeat(depth * 2) + desc(e));
      if (depth < 4) for (const c of e.children) walk(c, depth + 1);
    };
    walk(card, 0);
    return out.join("\n");
  });
}

for (const path of PATHS) {
  test(`측정 ${path}`, async ({ page, browser, baseURL }) => {
    const cookies = path === "/my" ? [{ name: "kl_my", value: "1.2.3.4.5.6", url: baseURL! }] : [];
    const still = await browser.newContext({ ...devices["iPhone 13"], viewport: VIEWPORT, javaScriptEnabled: false, reducedMotion: "reduce", baseURL });
    await still.addCookies(cookies);
    const sp = await still.newPage();
    await open(sp, path);
    console.log(`=== ${path} SKELETON\n${await dump(sp)}`);
    await still.close();
    await page.context().addCookies(cookies);
    await open(page, path);
    console.log(`=== ${path} REAL\n${await dump(page)}`);
  });
}
