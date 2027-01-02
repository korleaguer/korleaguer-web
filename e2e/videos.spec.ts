import { expect, test, type Page } from "@playwright/test";
import { seenCode, VIDEOS_SEEN_COOKIE } from "@/lib/videosSeen";
import type { VideoItem } from "@/lib/api";

// 영상 메뉴 순서: 이 기기에서 안 본 영상이 먼저다(이슈 #642). 3초 본 영상만 뒤로 가고, 공유 주소로 연 영상은 이미 봤어도 맨 앞이다

// 시험 브라우저(Chromium)에는 MLB 영상 코덱(H.264)이 없고 CI가 MLB에 기대지 않게, 틀면 재생 위치만 흐르는 가짜 영상으로 바꾼다
test.beforeEach(async ({ page }) => {
  await page.route(/\.(m3u8|mp4)(\?|$)/, (route) => route.abort());
  await page.addInitScript(() => {
    const state = new WeakMap<HTMLMediaElement, { time: number; timer?: number }>();
    const of = (el: HTMLMediaElement) => {
      let s = state.get(el);
      if (!s) state.set(el, (s = { time: 0 }));
      return s;
    };
    const proto = HTMLMediaElement.prototype;
    Object.defineProperty(proto, "currentTime", {
      configurable: true,
      get(this: HTMLMediaElement) {
        return of(this).time;
      },
      set(this: HTMLMediaElement, value: number) {
        of(this).time = value;
      },
    });
    proto.play = function () {
      const s = of(this);
      if (s.timer === undefined) {
        this.dispatchEvent(new Event("play"));
        this.dispatchEvent(new Event("playing"));
        s.timer = window.setInterval(() => {
          s.time += 0.25;
          this.dispatchEvent(new Event("timeupdate"));
        }, 250);
      }
      return Promise.resolve();
    };
    proto.pause = function () {
      const s = of(this);
      if (s.timer === undefined) return;
      window.clearInterval(s.timer);
      s.timer = undefined;
      this.dispatchEvent(new Event("pause"));
    };
  });
});

/** 지금 목록의 제목(위에서부터) */
async function titles(page: Page) {
  await page.waitForSelector("[data-index]");
  return page.locator("[data-index] h2").allInnerTexts();
}

const seenCookie = async (page: Page) =>
  (await page.context().cookies(new URL("/videos", page.url()).href)).find((c) => c.name === VIDEOS_SEEN_COOKIE)?.value ?? "";

test("3초 본 영상은 다음에 열면 맨 뒤로 간다", async ({ page }) => {
  await page.goto("/videos");
  const before = await titles(page);
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
  // 보는 동안에는 순서가 그대로다
  expect(await titles(page)).toEqual(before);

  await page.reload();
  const after = await titles(page);
  // 화면 가까이 있는 장은 제목만, 먼 장은 '선수 제목'이라 끝부분으로 견준다
  expect(after.at(-1)).toContain(before[0]);
  expect(before[1]).toContain(after[0]);
});

test("휙 넘긴 영상은 본 것으로 남기지 않는다", async ({ page }) => {
  await page.goto("/videos");
  await titles(page);
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const list = document.querySelector("[data-index]")?.parentElement;
    if (list) list.scrollTop = list.clientHeight;
  });
  await page.waitForTimeout(2500);
  expect(await seenCookie(page)).toBe("");
});

test("이미 본 영상도 경기 주소로 열면 맨 앞에 나온다", async ({ page }) => {
  await page.goto("/videos");
  const first = (await titles(page))[0];
  const link = await page.locator('[data-index="0"] a[href^="/players/"]').getAttribute("href");
  const [, player, game] = link?.match(/\/players\/(\d+)\?game=(\d+)/) ?? [];
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
  await page.goto(`/videos?player=${player}&game=${game}`);
  expect((await titles(page))[0]).toBe(first);
});

test("앱을 내렸다가 돌아와 3초 보면 본 것으로 남는다", async ({ page }) => {
  await page.goto("/videos");
  await titles(page);
  const setVisible = (state: "hidden" | "visible") =>
    page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await setVisible("hidden");
  await page.waitForTimeout(3500);
  expect(await seenCookie(page)).toBe("");
  await setVisible("visible");
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
});

test("다른 화면에 갔다가 메뉴로 다시 열면 안 본 영상부터, 뒤로 가기로 돌아오면 보던 영상 그대로다", async ({ page }) => {
  await page.goto("/videos");
  const before = await titles(page);
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
  const shownFirst = page.locator('[data-index="0"] h2').filter({ visible: true });

  await page.locator('[data-index="0"] a[href^="/players/"]').click();
  await page.waitForURL(/\/players\//);
  await page.goBack();
  await expect(shownFirst).toHaveText(before[0]);

  await page.locator('[data-index="0"] a[href^="/players/"]').filter({ visible: true }).click();
  await page.waitForURL(/\/players\//);
  await page.locator('[data-site-header] a[href="/videos"]').click();
  await page.waitForURL(/\/videos$/);
  await expect(shownFirst).toHaveText(before[1]);
});

test("틀지 않은 영상은 본 것으로 남기지 않는다", async ({ page }) => {
  // 동작 줄이기 설정이면 누를 때까지 틀지 않는다
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/videos");
  await titles(page);
  await page.waitForTimeout(4500);
  expect(await seenCookie(page)).toBe("");
  await page.locator('[data-index="0"]').getByRole("button", { name: "재생", exact: true }).click();
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
});

test("영상을 멈추고 선수 버튼을 눌러 같은 경기의 다음 영상이 앞에 오면 저절로 튼다", async ({ page, request }) => {
  const { videos } = (await (await request.get("http://localhost:18555/api/videos")).json()) as { videos: VideoItem[] };
  const sameGame = (v: VideoItem) =>
    videos.filter((o) => o.game.gameId === v.game.gameId && o.game.playerId === v.game.playerId);
  const [a, b] = sameGame(videos.find((v) => sameGame(v).length > 1) as VideoItem);
  // 그 경기의 두 영상만 안 본 것으로 둔다
  const mine = videos.filter((v) => v.game.playerId === a.game.playerId && v !== a && v !== b);
  await page.context().addCookies([
    { name: VIDEOS_SEEN_COOKIE, value: mine.map((v) => seenCode(v.highlight)).join(""), domain: "localhost", path: "/videos" },
  ]);
  await page.goto(`/videos?player=${a.game.playerId}`);
  const first = page.locator('[data-index="0"]');
  await expect(first.locator("h2")).toHaveText(a.highlight.titleKo ?? "");
  const before = await seenCookie(page);
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).not.toBe(before);
  await first.getByRole("button", { name: "일시 정지" }).click();
  await expect(first.getByRole("button", { name: "재생", exact: true })).toBeVisible();

  await page.getByRole("group", { name: "선수 고르기" }).getByRole("button", { name: a.game.nameKo }).click();

  await expect(first.locator("h2")).toHaveText(b.highlight.titleKo ?? "");
  await expect(first).toBeInViewport({ ratio: 0.9 });
  await expect(first.getByRole("button", { name: "일시 정지" })).toBeVisible();
});

test("영상을 잠깐 보다가 다른 화면으로 가면 멈추고, 전에 본 기록은 그대로다", async ({ page }) => {
  await page.goto("/videos");
  await titles(page);
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
  await page.reload();
  await titles(page);
  const videosUrl = page.url();
  const seen = async () =>
    (await page.context().cookies(videosUrl)).find((c) => c.name === VIDEOS_SEEN_COOKIE)?.value ?? "";
  const before = await seen();
  const first = page.locator('[data-index="0"]');
  await expect(first.getByRole("button", { name: "일시 정지" })).toBeVisible();

  await first.locator('a[href^="/players/"]').click();
  await page.waitForURL(/\/players\//);
  const time = () =>
    page.evaluate(() => Math.max(...[...document.querySelectorAll("video")].map((video) => video.currentTime)));
  const left = await time();
  // 사파리는 숨은 영상도 계속 받아, 첫 장면이 뒤늦게 올 수 있다. 그래도 틀지 않는다
  await page.evaluate(() => document.querySelectorAll("video").forEach((v) => v.dispatchEvent(new Event("loadeddata"))));
  await page.waitForTimeout(3500);

  expect(await time()).toBe(left);
  expect(await seen()).toBe(before);
});

test("뒤로 가기로 돌아오면 보던 영상을 다시 붙여 튼다", async ({ page }) => {
  await page.goto("/videos");
  await titles(page);
  const first = page.locator('[data-index="0"]').filter({ visible: true });
  // hls.js가 영상을 붙이면 src가 blob: 주소가 된다
  await expect(first.locator("video")).toHaveAttribute("src", /^blob:/);

  await first.locator('a[href^="/players/"]').click();
  await page.waitForURL(/\/players\//);
  // 플레이어가 없어지면 src가 빠진다
  await expect(page.locator('[data-index="0"] video')).not.toHaveAttribute("src", /./);
  await page.goBack();

  await expect(first.locator("video")).toHaveAttribute("src", /^blob:/);
  await expect(first.getByRole("button", { name: "일시 정지" })).toBeVisible();
});

// 아이폰 사파리가 화면 위아래 띠 색을 다시 고르게, 경기 기록 창이 열린 채 돌아온 첫 화면은 영상 칸 없이 그린다(이슈 #644). 띠 색은
// 여기서 볼 수 없어 영상 칸이 두 프레임 빠지는지(한 프레임이면 그 화면이 그려지지 않는다)와 보던 자리 그대로 다시 보이는지만 본다
for (const { name, sheet, first } of [
  { name: "창이 열린 채 뒤로 오면 영상 칸 없는 화면을 한 번 그린 뒤 보던 영상을 보인다", sheet: true, first: ["빠짐", "빠짐"] },
  { name: "창을 닫고 뒤로 오면 보던 영상을 바로 보인다", sheet: false, first: ["보임", "보임"] },
]) {
  test(name, async ({ page }) => {
    // 녹화한 api에 선수 화면이 있는 이정후로 본다
    await page.goto("/videos?player=1");
    await titles(page);
    const second = page.locator('[data-index="1"]').filter({ visible: true });
    await second.scrollIntoViewIfNeeded();
    await expect(second).toBeInViewport({ ratio: 0.9 });
    await second.locator('a[href^="/players/"]').click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    if (!sheet) {
      await dialog.getByRole("button", { name: "닫기" }).click();
      await expect(dialog).toBeHidden();
    }
    await page.evaluate(() => {
      const feed = document.querySelector('[data-index="1"]')!;
      const path: HTMLElement[] = [];
      for (let el = feed.parentElement; el; el = el.parentElement) path.push(el);
      const frames: string[] = [];
      Object.assign(window, { frames });
      const look = () => {
        // Next가 숨겨 둔 동안(style.display)은 세지 않는다
        if (path.every((el) => el.style.display !== "none")) frames.push(feed.checkVisibility() ? "보임" : "빠짐");
        if (frames.length < 10) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.goBack();

    const frames = () => page.evaluate(() => (window as unknown as { frames: string[] }).frames);
    await expect.poll(async () => (await frames()).length).toBe(10);
    expect((await frames()).slice(0, 2)).toEqual(first);
    expect((await frames()).at(-1)).toBe("보임");
    await expect(second).toBeInViewport({ ratio: 0.9 });
  });
}

// 시즌 중 홈 '최근 폼' 창의 '마지막 경기 영상'처럼 창을 연 채 링크로 오는 길. 녹화한 api는 비시즌이라 그 창이 없어, 선수 화면의
// 경기 창 뒤에 있는 '영상 모두' 링크를 스크립트로 누른다(FeedFrame에는 같은 상황이다). 화면 프레임을 붙잡아, 불러오는 동안의 칸이
// 두 프레임을 채우기 전에 영상 화면으로 바뀌게 한다. 그때는 창이 이미 닫혀 있어 영상 화면의 칸이 이어서 기다려야 한다
test("창 안 링크로 오면 불러오는 칸에 이어 영상 칸도 늦게 보인다", async ({ page }) => {
  await page.goto("/videos?player=1");
  await titles(page);
  const game = await page.locator('[data-index="0"] a[href^="/players/"]').getAttribute("href");
  await page.goto(game!);
  await expect(page.getByRole("dialog")).toBeVisible();

  await page.evaluate(() => {
    const real = window.requestAnimationFrame.bind(window);
    const held: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (callback) => held.push(callback);
    Object.assign(window, {
      release: () => {
        window.requestAnimationFrame = real;
        held.forEach((callback) => real(callback));
      },
    });
    document.querySelector<HTMLAnchorElement>('a[href="/videos?player=1"]')!.click();
  });
  const first = page.locator('[data-index="0"]');
  await expect(first).toBeAttached();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(first).toBeHidden();

  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await expect(first).toBeVisible();
});
