import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { reelScenes, withoutRepeats } from "@/lib/gameReel";
import { videoShareId } from "@/lib/videoHosts";
import { seenCode, VIDEOS_SEEN_COOKIE } from "@/lib/videosSeen";
import type { VideoItem } from "@/lib/api";

// 영상 메뉴 순서: 이 기기에서 안 본 영상이 먼저다(이슈 #642). 3초 본 영상만 뒤로 가고, 공유 주소로 연 영상은 이미 봤어도 맨 앞이다

// 시험 브라우저(Chromium)에는 MLB 영상 코덱(H.264)이 없고 CI가 MLB에 기대지 않게, 틀면 재생 위치만 흐르는 가짜 영상으로 바꾼다
test.beforeEach(async ({ page }) => {
  // 영상은 받지 않고 기다리게만 둔다. 끊으면 '받지 못함'이라 다음 장면으로 건너뛴다(받지 못하는 시험만 따로 끊는다)
  await page.route(/\.(m3u8|mp4)(\?|$)/, () => {});
  await page.addInitScript(() => {
    const state = new WeakMap<HTMLMediaElement, { time: number; timer?: number; loading?: boolean; asked?: boolean }>();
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
    // 주소가 바뀌면 진짜 영상처럼 pause를 알리지 않고 멈추고, 첫 장면을 받으면 loadeddata를 알린다.
    // holdVideo가 true면 놓아줄 때까지 계속 받는 중으로 둔다(느린 회선)
    document.addEventListener(
      "emptied",
      (e) => {
        const el = e.target as HTMLMediaElement;
        const s = of(el);
        window.clearInterval(s.timer);
        Object.assign(s, { time: 0, timer: undefined, loading: true, asked: false });
        const arrive = () => {
          if ((window as { holdVideo?: boolean }).holdVideo) return void setTimeout(arrive, 50);
          s.loading = false;
          el.dispatchEvent(new Event("loadeddata"));
        };
        setTimeout(arrive);
      },
      true,
    );
    proto.play = function () {
      const s = of(this);
      if (s.loading) {
        s.asked = true;
        this.dispatchEvent(new Event("play"));
        this.dispatchEvent(new Event("waiting"));
      } else if (s.timer === undefined) {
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
      if (s.timer === undefined && !s.asked) return;
      window.clearInterval(s.timer);
      s.timer = undefined;
      s.asked = false;
      this.dispatchEvent(new Event("pause"));
    };
  });
});

/** 녹화한 api의 영상(서버가 준 순서) */
async function recordedVideos(request: APIRequestContext): Promise<VideoItem[]> {
  return ((await (await request.get("http://localhost:18555/api/videos")).json()) as { videos: VideoItem[] }).videos;
}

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
  const videos = withoutRepeats(await recordedVideos(request));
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

test("같은 장면을 다시 보여 주는 영상은 메뉴에서 빠지고, 그 자리에 원래 장면이 온다", async ({ page, request }) => {
  const videos = await recordedVideos(request);
  const isRepeat = (v: VideoItem) => /field view|korean call/i.test(v.highlight.title ?? "");
  // 이정후 823210 경기는 서버 대표가 '필드 뷰: 솔로 홈런'이고 원래 장면 '솔로 홈런 (시즌 5호)'는 목록 뒤쪽에 있다
  const at = videos.findIndex((v) => v.game.gameId === 823210);
  expect(isRepeat(videos[at])).toBe(true);
  const menu = withoutRepeats(videos);
  expect(menu[at].highlight.titleKo).toBe("솔로 홈런 (시즌 5호)");
  expect(menu.filter(isRepeat)).toEqual([]);
  expect(menu).toHaveLength(videos.filter((v) => !isRepeat(v)).length);

  await page.goto("/videos");
  const shown = await titles(page);
  expect(shown.filter((t) => t.includes("필드 뷰") || t.includes("한국어 중계"))).toEqual([]);
});

test("원래 장면이 없는 경기에서는 다시 보여 주는 영상을 빼지 않는다", () => {
  const video = (gameId: number, title: string, durationSec = 30) =>
    ({ game: { playerId: 1, gameId }, highlight: { title, durationSec } }) as unknown as VideoItem;
  const list = [video(1, "Field View: Lee's homer"), video(2, "Korean call of Lee's homer"), video(2, "Lee discusses his homer", 132)];
  expect(withoutRepeats(list)).toEqual(list);
});

test("메뉴에서 뺀 영상도 전에 공유한 주소로 열면 그 영상부터 보인다", async ({ page, request }) => {
  const videos = await recordedVideos(request);
  const repeat = videos.find((v) => v.game.gameId === 823210) as VideoItem;
  await page.goto(`/videos?v=${videoShareId(repeat.highlight)}`);
  await expect(page.locator('[data-index="0"] h2')).toHaveText("필드 뷰: 솔로 홈런");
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

// 경기 주소로 열면 우리 선수 장면들 다음에 경기 하이라이트까지 저절로 이어진다(이슈 #693). 8월 4일 텍사스전은 이정후 장면이 여섯인데,
// 1분 넘는 모음 하나는 빠져 다섯이 이어진다
test.describe("경기 이어 보기", () => {
  const GAME = "/videos?player=1&game=822867";
  const first = (page: Page) => page.locator('[data-index="0"]').filter({ visible: true });
  /** 지금 영상이 끝난 것처럼 알린다 */
  const end = (page: Page) => first(page).locator("video").dispatchEvent("ended");

  test("장면이 끝나면 다음 장면으로, 마지막 장면이 끝나면 경기 하이라이트로 이어지고 처음으로 돌아간다", async ({ page }) => {
    await page.goto(GAME);
    const title = first(page).locator("h2");
    const scenes = first(page).getByRole("button", { name: "이정후 장면" });
    const recap = first(page).getByRole("button", { name: "경기 하이라이트 3:56" });
    await expect(title).toHaveText("솔로 홈런 (시즌 7호)");
    await first(page).locator("video").evaluate((v) => Object.assign(window, { video: v }));
    for (const next of ["우익수 쪽 언더핸드 캐치", "경기 2번째 홈런 (시즌 8호)", "매끄러운 슬라이딩 캐치", "희생플라이"]) {
      await end(page);
      await expect(title).toHaveText(next);
      await expect(scenes).toHaveAttribute("aria-current", "true");
    }
    await end(page);
    await expect(title).toHaveText("경기 하이라이트");
    await expect(recap).toHaveAttribute("aria-current", "true");
    // 새 <video>면 아이폰이 소리 켠 영상을 저절로 틀지 못하게 막는다
    expect(await first(page).locator("video").evaluate((v) => v === (window as unknown as { video: Element }).video)).toBe(true);
    await end(page);
    await expect(title).toHaveText("솔로 홈런 (시즌 7호)");
  });

  test("멈춰 두고 '경기 하이라이트'를 누르면 바로 틀고, 본 영상으로는 남기지 않는다", async ({ page }) => {
    await page.goto(GAME);
    await first(page).getByRole("button", { name: "일시 정지" }).click();
    await first(page).getByRole("button", { name: /^경기 하이라이트/ }).click();
    await expect(first(page).locator("h2")).toHaveText("경기 하이라이트");
    await expect(first(page).getByRole("button", { name: "일시 정지" })).toBeVisible();
    const before = await seenCookie(page);
    await page.waitForTimeout(3800);
    expect(await seenCookie(page)).toBe(before);
  });

  test("이어 본 장면은 뒤에 따로 또 나오지 않고, 선수 버튼을 누르면 장면 하나짜리 목록으로 돌아간다", async ({ page }) => {
    await page.goto(GAME);
    const list = await titles(page);
    expect(list.filter((t) => t.includes("매끄러운 슬라이딩 캐치")).length).toBe(1); // 8월 4일 것은 이어 보기 안, 남은 하나는 다른 경기
    expect(list[1]).toContain("레인저스전 투홈런 경기");
    const reel = page.getByRole("group", { name: "이어 보는 영상" });
    await expect(reel).toHaveCount(1);
    await page.getByRole("group", { name: "선수 고르기" }).getByRole("button", { name: "이정후" }).click();
    await expect(reel).toHaveCount(0);
  });

  test("같은 영상이 두 번 오면 하나만 이어 본다(같은 주소가 잇달으면 플레이어가 멈춘다)", () => {
    const scene = (hlsUrl: string) => ({ highlight: { title: "Homer", titleKo: null, durationSec: 30, imageUrl: null, hlsUrl, mp4Url: null } });
    expect(reelScenes([scene("a"), scene("a"), scene("b")]).map((v) => v.highlight.hlsUrl)).toEqual(["a", "b"]);
  });

  test("지금 묶음의 이름을 다시 누르면 그 영상을 처음부터 튼다", async ({ page }) => {
    await page.goto(GAME);
    const video = first(page).locator("video");
    const time = () => video.evaluate((v: HTMLVideoElement) => v.currentTime);
    await expect.poll(time).toBeGreaterThan(0);
    await video.evaluate((v: HTMLVideoElement) => void (v.currentTime = 9));
    await expect.poll(time).toBeGreaterThan(8);
    await first(page).getByRole("button", { name: "이정후 장면" }).click();
    await expect.poll(time).toBeLessThan(5);
    await expect(first(page).getByRole("button", { name: "일시 정지" })).toBeVisible();
  });

  test("다음 영상을 받는 중에 멈춰도 다시 틀 수 있고, 오래 걸리면 받는 중 표시가 뜬다", async ({ page }) => {
    await page.goto(GAME);
    const pause = first(page).getByRole("button", { name: "일시 정지" });
    const play = first(page).getByRole("button", { name: "재생", exact: true });
    const spinner = first(page).locator(".animate-spin");
    const time = () => first(page).locator("video").evaluate((v: HTMLVideoElement) => v.currentTime);
    await expect.poll(time).toBeGreaterThan(0);

    const hold = (on: boolean) => page.evaluate((v) => void ((window as { holdVideo?: boolean }).holdVideo = v), on);
    await hold(true);
    await first(page).getByRole("button", { name: /^경기 하이라이트/ }).click();
    await expect(spinner).toBeVisible();
    // 답답해서 한 번 더 눌러도 표시가 다시 뜬다
    await first(page).getByRole("button", { name: /^경기 하이라이트/ }).click();
    await expect(spinner).toBeHidden();
    await expect(spinner).toBeVisible();
    await pause.click();
    await expect(play).toBeVisible();
    await expect(spinner).toBeHidden();

    await hold(false);
    await page.waitForTimeout(300);
    await expect(play).toBeVisible();
    await play.click();
    await expect(pause).toBeVisible();
    await expect.poll(time).toBeGreaterThan(0);
  });

  // 영상 부품은 받지 못한 것을 <video>의 error로 알리지 않는다. 신호를 흉내 내지 않고 요청을 실제로 끊는다
  test("받지 못한 장면은 건너뛰고, 마지막 영상까지 받지 못하면 안내를 보이고 누르면 다시 받는다", async ({ page }) => {
    let broken = true;
    let retried = 0;
    await page.route(/\.m3u8(\?|$)/, (route) => {
      if (broken) return route.abort();
      retried++;
    });
    await page.goto(GAME);
    const title = first(page).locator("h2");
    const notice = first(page).getByText("영상을 불러오지 못했어요");
    await expect(notice).toBeVisible({ timeout: 25_000 });
    await expect(title).toHaveText("경기 하이라이트");

    broken = false;
    await first(page).getByRole("button", { name: "다시 불러오기" }).click();
    await expect(notice).toBeHidden();
    await expect.poll(() => retried).toBeGreaterThan(0);
  });

  test.describe("동작 줄이기", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    test("누르기 전에 첫 장면을 받지 못해 건너뛰어도 저절로 틀지 않는다", async ({ page }) => {
      let blocked: string | undefined;
      await page.route(/\.m3u8(\?|$)/, (route) => {
        blocked ??= route.request().url();
        // 첫 장면만 끊고 나머지는 기다리게 둔다
        if (route.request().url() === blocked) return route.abort();
      });
      await page.goto(GAME);
      await expect(first(page).locator("h2")).toHaveText("우익수 쪽 언더핸드 캐치", { timeout: 15_000 });
      await page.waitForTimeout(500);
      await expect(first(page).getByRole("button", { name: "재생", exact: true })).toBeVisible();
    });
  });

  test("진행 막대를 잡고 있는 사이 영상이 끝나도 놓을 때까지 넘기지 않고, 옮긴 자리부터 다시 튼다", async ({ page }) => {
    await page.goto(GAME);
    const title = first(page).locator("h2");
    const video = first(page).locator("video");
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
    // 가짜 영상은 길이를 받지 않아 막대를 잡을 수 없다. 받은 것처럼 만든다
    await video.evaluate((v: HTMLVideoElement) => Object.defineProperties(v, { readyState: { value: 4 }, duration: { value: 30 } }));
    const box = (await first(page).getByRole("slider").boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height - 4);
    await page.mouse.down();
    // 끝까지 받기를 기다리지 않고, 영상이 끝나 멈춘 것처럼 만든다
    await video.evaluate((v: HTMLVideoElement) => {
      v.pause();
      Object.defineProperty(v, "ended", { value: true });
      v.dispatchEvent(new Event("ended"));
    });
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height - 4);
    await page.waitForTimeout(300);
    await expect(title).toHaveText("솔로 홈런 (시즌 7호)");
    await page.mouse.up();
    await expect(first(page).getByRole("button", { name: "일시 정지" })).toBeVisible();
    expect(await video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeLessThan(8);
    await expect(title).toHaveText("솔로 홈런 (시즌 7호)");
  });

  test("경기 하이라이트가 없고 장면이 하나뿐인 경기는 그 장면만 되풀이한다", async ({ page }) => {
    await page.goto("/videos?player=1&game=823950");
    await expect(first(page).locator("video")).toHaveJSProperty("loop", true);
    await expect(page.getByRole("group", { name: "이어 보는 영상" })).toHaveCount(0);
  });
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
// 경기 창 뒤에 있는 영상 '전체 보기' 링크를 스크립트로 누른다(FeedFrame에는 같은 상황이다). 화면 프레임을 붙잡아, 불러오는 동안의 칸이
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
