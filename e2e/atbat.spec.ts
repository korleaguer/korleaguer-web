import { expect, test, type Page } from "@playwright/test";

// 경기 상세 창의 '타석 다시 보기'(AtBatReplay, 이슈 #650). 녹화 자료의 이정후 5월 1일 2차전(823471)에 공 궤적 기록이 있다.
// 그림(캔버스) 자체는 보지 않는다. 무대 위 글자와 아래 공 목록이 기록대로 나오는지, 휴대폰 폭에서 넘치지 않는지 본다

const GAME = "/players/1?game=823471";

async function open(page: Page) {
  // 하이라이트 영상·사진은 MLB 서버 주소라 시험에서는 받지 않는다
  await page.route(
    (url) => url.hostname !== "localhost",
    (route) => route.abort(),
  );
  await page.goto(GAME);
  // 더블헤더 날이라 창이 1차전으로 열린다
  await page.getByRole("button", { name: "2차전" }).click();
  await expect(page.getByRole("group", { name: "타석" })).toBeVisible();
}

/** 앱(korleaguer-app)이 문서를 그리기 전에 기기 글자 배율을 넣는 것과 같다(layout.spec.ts) */
async function appFontScale(page: Page, scale: number) {
  await page.addInitScript((value) => {
    const mark = () => {
      const root = document.documentElement;
      if (!root) return false;
      root.setAttribute("data-app", "android");
      root.style.setProperty("--app-font-scale", String(value));
      return true;
    };
    if (!mark()) new MutationObserver((_, o) => mark() && o.disconnect()).observe(document, { childList: true });
  }, scale);
}

/** 투구 화면 왼쪽 가운데 한 점의 불투명도(0~255). 구장 그림이 그려지면 255다(그림이 없으면 어둡게 덮는 층만 있어 그보다 낮다) */
async function zoneBackdropAlpha(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[role="img"]');
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return -1;
    return context.getImageData(Math.round(canvas.width * 0.08), Math.round(canvas.height * 0.5), 1, 1).data[3];
  });
}

const tabs = (page: Page) => page.getByRole("group", { name: "타석" }).getByRole("button");
const pitches = (page: Page) => page.getByRole("list", { name: "들어온 공" }).getByRole("button");

/** 다시 보기(타석 탭부터 공 목록까지) 안에서 화면 오른쪽 밖으로 나간 것. 가로로 미는 타석 탭 안은 뺀다 */
async function overflowing(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const root = document.querySelector('[role="group"][aria-label="타석"]')?.parentElement;
    if (!root) return ["다시 보기가 없다"];
    const scroller = root.querySelector('[role="group"][aria-label="타석"]');
    const out: string[] = [];
    for (const el of root.querySelectorAll("*")) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.right <= width + 1 || scroller?.contains(el)) continue;
      out.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 20)}" 오른쪽 끝 ${Math.round(rect.right)}px`);
      if (out.length >= 5) break;
    }
    return out;
  });
}

test.describe("동작 줄이기(결과 장면이 바로 보인다)", () => {
  test.use({ reducedMotion: "reduce" });

  test("가장 멀리 간 안타 타석이 먼저 보이고, 무대와 공 목록이 그 타석 기록이다", async ({ page }) => {
    await open(page);
    await expect(tabs(page)).toHaveCount(5);
    await expect(tabs(page).first()).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("img", { name: "2회 우전 안타 투구 그림" })).toBeVisible();
    // 타석이 끝난 장면: 1볼 2스트라이크에서 쳤고, 아웃은 그대로 1. 1루 주자가 3루로 가 1·3루가 됐다
    await expect(page.getByRole("img", { name: "볼 1 스트라이크 2 아웃 1" })).toBeVisible();
    await expect(page.getByRole("img", { name: "주자 1루 3루", exact: true })).toBeVisible();
    await expect(pitches(page)).toHaveCount(4);
    await expect(pitches(page).nth(0)).toContainText("스트라이크");
    await expect(pitches(page).nth(0)).toContainText("151");
    await expect(pitches(page).nth(3)).toHaveAttribute("aria-current", "true");
    // 친 공이라 타구 화면으로 바꿀 수 있다
    await expect(page.getByRole("group", { name: "보는 화면" })).toBeVisible();
  });

  test("타석을 바꾸면 그 타석의 공이 나오고, 볼넷에는 타구 화면이 없다", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: /6회\s*볼넷/ }).click();
    await expect(page.getByRole("img", { name: "6회 볼넷 투구 그림" })).toBeVisible();
    await expect(pitches(page)).toHaveCount(5);
    await expect(page.getByRole("img", { name: "볼 3 스트라이크 1 아웃 0" })).toBeVisible();
    await expect(page.getByRole("img", { name: "주자 1루", exact: true })).toBeVisible();
    await expect(page.getByRole("group", { name: "보는 화면" })).toHaveCount(0);
  });

  /** 타구 화면에 구장이 보이는지: 가운데 아래는 내야 잔디라 초록이 가장 세다 */
  const grassShown = async (page: Page) => {
    const shot = (await page.locator('canvas[role="img"]').screenshot()).toString("base64");
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const [r, g, b] = context.getImageData(Math.round(image.width * 0.3), Math.round(image.height * 0.78), 1, 1).data;
      return g > r + 15 && g > b + 15;
    }, shot);
  };

  for (const webgl of ["있음", "없음", "보는 중에 잃음"]) {
    test(`'타구'를 누르면 구장 위에 타구 길이 바로 보인다(WebGL ${webgl})`, async ({ page }) => {
      if (webgl === "없음")
        await page.addInitScript(() => {
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
            return type.startsWith("webgl") ? null : Reflect.apply(original, this, [type, ...rest]);
          } as typeof original;
        });
      await open(page);
      const layer = page.locator("div.pointer-events-none").filter({ has: page.locator("canvas") });
      await expect(layer).toHaveCSS("opacity", "0");
      await page.getByRole("group", { name: "보는 화면" }).getByRole("button", { name: "타구" }).click();
      await expect(layer).toHaveCSS("opacity", "1");
      await expect.poll(() => grassShown(page)).toBe(true);
      if (webgl !== "보는 중에 잃음") return;
      const park = layer.locator("canvas").first();
      /** WebGL을 잃게 하거나 되살리고, 그 알림이 온 뒤 구장이 무엇으로 그려지는지(WebGL 캔버스에 그림이 올라가 있는지) */
      const change = (to: "lost" | "restored") =>
        park.evaluate(async (canvas: HTMLCanvasElement, to) => {
          const gl = canvas.getContext("webgl")!;
          const keep = window as unknown as { loser?: WEBGL_lose_context };
          keep.loser ??= gl.getExtension("WEBGL_lose_context")!;
          // 그리기가 멈춘 뒤에 바꿔야 멈춘 화면을 다시 그리는지 볼 수 있다
          await new Promise((done) => setTimeout(done, 300));
          let draws = 0;
          const draw = gl.drawArrays.bind(gl);
          gl.drawArrays = (...args) => {
            draws++;
            draw(...args);
          };
          const told = new Promise((done) => canvas.addEventListener(`webglcontext${to}`, done, { once: true }));
          if (to === "lost") keep.loser.loseContext();
          else keep.loser.restoreContext();
          await told;
          await new Promise((done) => setTimeout(done, 100));
          return draws;
        }, to);
      expect(await change("lost")).toBe(0);
      expect(await grassShown(page)).toBe(true);
      // 되살아나면 느린 세로 띠에서 WebGL로 돌아간다
      expect(await change("restored")).toBeGreaterThan(0);
      expect(await grassShown(page)).toBe(true);
    });
  }

  test("공을 누르면 그 공까지의 볼카운트가 보인다", async ({ page }) => {
    await open(page);
    await pitches(page).nth(1).click();
    await expect(pitches(page).nth(1)).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("img", { name: "볼 0 스트라이크 2 아웃 1" })).toBeVisible();
    // 타석이 끝나기 전이라 주자는 시작할 때 그대로(1루)다
    await expect(page.getByRole("img", { name: "주자 1루", exact: true })).toBeVisible();
  });

  test("타석 뒤 주자를 모르는 기록은 이닝이 끝났을 때만 주자를 비운다", async ({ page }) => {
    // 타석 뒤 주자가 생기기 전에 받은 경기처럼 그 값을 뺀다. 7회 타석은 주자 1루에서 시작한 것으로 바꾼다
    await page.route("**/players/1/games/823471*", async (route) => {
      const detail = await (await route.fetch()).json();
      for (const play of detail.plays) delete play.track.runnersAfter;
      detail.plays[3].track.onFirst = true;
      await route.fulfill({ json: detail });
    });
    await open(page);
    // 2회 안타: 타석 뒤를 몰라 시작할 때 주자(1루)를 그대로 둔다
    await expect(page.getByRole("img", { name: "주자 1루", exact: true })).toBeVisible();
    // 7회 직선타로 3아웃: 이닝이 끝나 주자가 없다
    await page.getByRole("button", { name: /7회\s*우익수 직선타/ }).click();
    await expect(page.getByRole("img", { name: "주자 없음", exact: true })).toBeVisible();
  });

  test("타점을 올린 타석은 바뀐 점수를 강조하고, 투수가 점수를 내준 타석은 숫자만 바꾼다", async ({ page }) => {
    // 동작 줄이기라 타석을 고르자마자 끝난 장면이 나온다(강조 class는 그대로 붙고 움직임만 없다)
    const scores = page.locator("b.atbat-figure");
    await open(page);
    // 9회 적시타: 원정 4 → 5. 점수판의 숫자 둘이 원정 · 홈 점수다
    await page.getByRole("button", { name: /9회\s*중전 안타/ }).click();
    await expect(scores.nth(0)).toHaveText("5");
    await expect(scores.nth(1)).toHaveText("4");
    await expect(page.locator(".atbat-score-pop")).toHaveText("5");

    // 같은 기록을 투수 경기로 바꾸면 그 타석은 실점이다
    await page.route("**/players/1/games/823471*", async (route) => {
      const detail = await (await route.fetch()).json();
      await route.fulfill({ json: { ...detail, role: "PITCHER" } });
    });
    await page.goto(GAME);
    await page.getByRole("button", { name: "2차전" }).click();
    await page.getByRole("group", { name: "상대 타자" }).getByRole("button", { name: /9회\s*중전 안타/ }).click();
    await expect(scores.nth(0)).toHaveText("5");
    await expect(scores.nth(1)).toHaveText("4");
    await expect(page.locator(".atbat-score-pop")).toHaveCount(0);
  });

  test("비거리는 떠서 간 타구에만 나오고, 땅볼의 '2m'는 보이지 않는다", async ({ page }) => {
    // 2회 안타는 발사각 -17도 땅볼이다. 기록의 비거리 2m는 홈 앞에서 처음 땅에 닿은 곳이라 날아간 거리가 아니다
    await open(page);
    await expect(page.getByText("타구 147km/h · 발사각 -17°", { exact: true })).toBeVisible();
    // 9회 안타는 40m 날아가 떨어진 뒤 굴러갔다
    await page.getByRole("button", { name: /9회\s*중전 안타/ }).click();
    await expect(page.getByText("타구 134km/h · 발사각 10° · 40m", { exact: true })).toBeVisible();

    // 공 기록이 없는 경기의 타석 목록도 같은 규칙이다
    await page.route("**/players/1/games/823471*", async (route) => {
      const detail = await (await route.fetch()).json();
      await route.fulfill({ json: { ...detail, plays: detail.plays.map((play: object) => ({ ...play, track: null })) } });
    });
    await page.goto(GAME);
    await page.getByRole("button", { name: "2차전" }).click();
    await expect(page.getByText("타구 147km/h · 발사각 -17°", { exact: true })).toBeVisible();
    await expect(page.getByText("타구 134km/h · 발사각 10° · 40m", { exact: true })).toBeVisible();
  });

  test("하이라이트를 누르면 무대 자리에서 영상이 뜨고, '공 보기'로 돌아온다", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: /결승 적시타/ }).click();
    await expect(page.getByRole("figure", { name: "결승 적시타 영상" })).toBeFocused();
    await page.getByRole("button", { name: "‹ 공 보기" }).click();
    await expect(page.getByRole("figure", { name: "결승 적시타 영상" })).toHaveCount(0);
    // 누른 버튼이 영상과 함께 사라지므로 포커스가 무대로 간다(키보드·낭독기가 자리를 잃지 않게)
    await expect(page.getByRole("button", { name: "2회 우전 안타 처음부터 다시 보기" })).toBeFocused();
  });

  test("처음에 못 받은 구장 그림은 타석을 바꾸면 다시 받아 바로 그린다", async ({ page }) => {
    let failedOnce = false;
    await page.route("**/atbat/v3/bg-*.jpg", (route) => {
      if (failedOnce) return route.fallback();
      failedOnce = true;
      return route.abort();
    });
    await open(page);
    await expect.poll(() => failedOnce).toBe(true);
    await expect.poll(() => zoneBackdropAlpha(page)).toBeLessThan(255);
    await page.getByRole("button", { name: /7회\s*우익수 직선타/ }).click();
    await expect.poll(() => zoneBackdropAlpha(page)).toBe(255);
  });

  test("영상이 없는 타석은 버튼 옆에서 알린다", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "2회 우전 안타 영상 보기" }).click();
    await expect(page.getByRole("button", { name: "2회 우전 안타 영상 보기" })).toHaveAccessibleDescription("이 장면 영상은 아직 없어요.");
  });

  test("휴대폰 폭에서 가로로 넘치지 않는다", async ({ page }) => {
    await open(page);
    expect(await overflowing(page)).toEqual([]);
    // 보통 글자 크기에서는 점수판이 읽히므로 같은 내용을 무대 아래에 다시 쓰지 않는다
    await expect(page.locator(".atbat-large-text")).toBeHidden();
  });

  test("앱 큰 글씨(2배)에서 가로로 넘치지 않고, 점수판 내용이 무대 아래에 글자로도 나온다", async ({ page }) => {
    await appFontScale(page, 2);
    await open(page);
    await expect(page.locator("html")).toHaveCSS("font-size", "32px");
    expect(await overflowing(page)).toEqual([]);
    // 무대 위 점수판은 px에 묶여 커지지 않는다. 이닝 · 아웃 · 주자 · 점수를 글자 크기 설정대로 한 번 더 보인다
    await expect(page.locator(".atbat-large-text")).toBeVisible();
    await expect(page.locator(".atbat-large-text")).toHaveText(/^2회[초말] · (무사|[12]사) 1·3루 · \S+ \d+ : \d+ \S+$/);
    // 무대 안 버튼은 무대 높이(px)에 맞춰 글자 배율과 상관없이 44px다
    await page.getByRole("button", { name: /결승 적시타/ }).click();
    expect((await page.getByRole("button", { name: "‹ 공 보기" }).boundingBox())?.height).toBe(44);
  });

  test("앱 작은 글씨(0.85배)에서도 타석 탭과 공 줄이 44px보다 낮아지지 않는다", async ({ page }) => {
    await appFontScale(page, 0.85);
    await open(page);
    await expect(page.locator("html")).toHaveCSS("font-size", "13.6px");
    for (const button of [...(await tabs(page).all()), ...(await pitches(page).all())]) {
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test("공이 차례로 들어오고, 아직 안 던진 공은 가려 둔다", async ({ page }) => {
  await open(page);
  // 첫 공이 닿기 전: 목록은 번호만 보인다
  await expect(pitches(page).nth(3)).toHaveAccessibleName("4구");
  // 친 공의 결과 글자는 맞는 순간이 아니라 타구가 끝까지 갔을 때 뜬다
  const call = page.locator("div[aria-hidden]").filter({ has: page.locator(".atbat-call") });
  await expect(pitches(page).nth(3)).not.toHaveAccessibleName("4구", { timeout: 30_000 });
  await expect(call).toHaveCSS("opacity", "0");
  await expect(call).toHaveCSS("opacity", "1", { timeout: 10_000 });
  // 다 보고 나면 마지막 공까지 드러나고 타구 화면으로 바꿀 수 있다
  await expect(page.getByRole("group", { name: "보는 화면" })).toBeVisible({ timeout: 30_000 });
  await expect(pitches(page).nth(3)).toContainText("타격");
});

test("마지막 공만 다시 보면 결과 글자가 잠깐 떴다가 사라진다", async ({ page }) => {
  await open(page);
  await pitches(page).nth(3).click();
  const call = page.locator("div[aria-hidden]").filter({ has: page.locator(".atbat-call") });
  await expect(call).toHaveCSS("opacity", "1", { timeout: 10_000 });
  await expect(call).toHaveCSS("opacity", "0", { timeout: 10_000 });
});

for (const scale of [0.85, 1, 2]) {
  test(`타자 동작 자료의 출처 링크 둘은 높이가 44px 이상이고 서로 겹치지 않는다(글자 ${scale}배)`, async ({ page }) => {
    if (scale !== 1) await appFontScale(page, scale);
    await open(page);
    const links = page.getByRole("link", { name: /Driveline OpenBiomechanics Project|CC BY-NC-SA 4\.0/ });
    await expect(links).toHaveCount(2);
    await links.last().scrollIntoViewIfNeeded();
    const [a, b] = await links.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      }),
    );
    expect(Math.min(a.bottom - a.top, b.bottom - b.top)).toBeGreaterThanOrEqual(44);
    expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
  });
}

test("타자 그림은 성긴 묶음(여덟 장에 한 장)을 다 받은 뒤에야 나머지를 요청한다", async ({ page }) => {
  // 모두 한꺼번에 요청하면 서버가 대역을 고루 나눠 보내, 느린 망에서는 움직임 전체를 덮는 첫 묶음까지 다 같이 늦게 끝난다
  const asked: number[] = [];
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/atbat/v3/*/a*.webp", async (route) => {
    asked.push(Number(/a(\d{3})\.webp/.exec(route.request().url())?.[1]));
    await held;
    await route.fallback();
  });
  await open(page);
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  // 첫 묶음을 못 받고 있는 동안에는 다음 묶음을 요청하지 않는다
  await page.waitForTimeout(500);
  expect(asked.filter((frame) => frame % 8 !== 0)).toEqual([]);
  release();
  await expect.poll(() => asked.some((frame) => frame % 2 === 1)).toBe(true);
});

test("타자 그림을 두 장에 한 장까지 받으면 나머지를 기다리지 않고 재생을 시작한다", async ({ page }) => {
  // 장면을 촘촘하게 늘려 받는 양이 두 배가 됐다. 다 받을 때까지 기다리면 중간 빠르기 망에서 첫 재생이 그만큼 늦어진다.
  // 마지막 묶음(홀수 장면)을 붙잡아 두고, 다 못 받았을 때 시작하는 3초 타이머가 울리기 전에 첫 공이 들어오는지 본다
  let last = false;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/atbat/v3/*/a*.webp", async (route) => {
    if (Number(/a(\d{3})\.webp/.exec(route.request().url())?.[1]) % 2 === 1) {
      last = true;
      await held;
    }
    await route.fallback();
  });
  await page.clock.install();
  await open(page);
  // 시계를 세워 두고 그림만 받는다. 시계는 아래에서 2.5초만 돌린다. 3초 타이머로 시작했다면 첫 공은 그보다 1.9초 뒤(던지기 전 뜸과
  // 공이 나는 시간)에야 들어오므로, 2.5초 안에 들어왔다면 타이머가 아니라 그림을 받아서 시작한 것이다.
  // 세우는 시각은 지금보다 조금 뒤여야 한다(지난 시각으로는 세울 수 없다). 시험이 여럿 함께 돌아 느리면 그 사이에 시각이 지나므로 다시 잡는다
  await expect(async () => {
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 300);
  }).toPass({ timeout: 5000 });
  await expect.poll(() => last).toBe(true);
  await expect(pitches(page).nth(0)).toHaveAccessibleName("1구");
  await page.clock.runFor(2500);
  await expect(pitches(page).nth(0)).not.toHaveAccessibleName("1구");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  release();
});
