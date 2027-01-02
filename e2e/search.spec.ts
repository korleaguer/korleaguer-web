import { expect, test, type APIRequestContext } from "@playwright/test";

// 검색엔진이 읽는 것: /robots.txt, /sitemap.xml, 화면의 대표 주소(canonical)와 noindex(이슈 #640).
// 틀려도 화면에는 보이지 않아 시험으로 지킨다

// 메타를 <head>에 넣은 완성 HTML을 받게 네이버 수집기로 부른다(보통 브라우저에는 메타가 본문 뒤로 흘러온다, next.config.ts)
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)" };

/** 녹화에 상세 응답이 있는 선수. 나머지 선수 페이지는 가짜 api가 404를 준다 */
const RECORDED_PLAYER = "/players/1";

async function read(request: APIRequestContext, path: string) {
  const res = await request.get(path, { headers: HEADERS });
  const html = await res.text();
  const head = html.slice(0, html.indexOf("</head>"));
  return {
    status: res.status(),
    canonical: /<link rel="canonical" href="([^"]*)"/.exec(head)?.[1] ?? null,
    noindex: /<meta name="robots" content="[^"]*noindex/.test(html),
  };
}

async function sitemapUrls(request: APIRequestContext) {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  return [...(await res.text()).matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => new URL(m[1]));
}

test("robots.txt는 관리자 화면만 막고 사이트맵 주소를 적는다", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const lines = (await res.text()).split("\n");
  // noindex 화면을 막으면 검색엔진이 noindex를 읽지 못한다
  expect(lines.filter((line) => line.startsWith("Disallow:"))).toEqual(["Disallow: /admin"]);
  const [page] = await sitemapUrls(request);
  expect(lines).toContain(`Sitemap: ${page.origin}/sitemap.xml`);
});

test("사이트맵에는 색인할 화면과 모든 선수 페이지만 있다", async ({ request }) => {
  const paths = (await sitemapUrls(request)).map((url) => url.pathname);
  expect(paths).toEqual([
    ...["/", "/news", "/videos", "/records", "/moves", "/privacy"],
    ...[1, 2, 3, 4, 5, 6].map((id) => `/players/${id}`),
  ]);
});

test("사이트맵의 화면은 열리고 noindex가 없으며 대표 주소가 사이트맵 주소와 같다", async ({ request }) => {
  const urls = (await sitemapUrls(request)).filter((url) => !url.pathname.startsWith("/players/") || url.pathname === RECORDED_PLAYER);
  for (const url of urls) {
    const page = await read(request, url.pathname);
    expect(page.status, url.pathname).toBe(200);
    expect(page.noindex, url.pathname).toBe(false);
    // 홈은 Next가 끝의 '/'를 빼고 적는다. 주소로 풀면 같다
    expect(page.canonical && new URL(page.canonical).href, url.pathname).toBe(url.href);
  }
});

test("내용과 상관없는 ?값은 대표 주소에서 빠지고, 내용을 고르는 ?값이 있으면 대표 주소를 달지 않는다", async ({ request }) => {
  for (const path of ["/", "/news", "/videos", "/records", RECORDED_PLAYER]) {
    const { canonical } = await read(request, `${path}?utm_source=kakao`);
    expect(canonical && new URL(canonical).pathname + new URL(canonical).search, path).toBe(path);
  }
  // 뺀 묶음('한 시즌 최다')의 옛 주소도 기록 화면으로 열린다(이슈 #672)
  const old = await read(request, "/records?best=hits");
  expect(old.status).toBe(200);
  expect(old.canonical && new URL(old.canonical).pathname).toBe("/records");
  const picked = [
    ...["/news?player=이정후", "/news?q=홈런", "/records?stat=hits"],
    ...[`${RECORDED_PLAYER}?game=1`, "/videos?player=1", "/videos?v=1"],
  ];
  for (const path of picked) expect((await read(request, path)).canonical, path).toBeNull();
});

test("선수 화면에서 경기 창을 열면 대표 주소도 그 경기 주소가 되고, 닫으면 돌아온다", async ({ page }) => {
  // 브라우저 공유 버튼은 대표 주소를 보낸다. 창이 열린 채 공유한 링크에서 경기가 빠지지 않게 한다
  const canonical = async () => {
    const url = new URL((await page.locator('link[rel="canonical"]').getAttribute("href")) ?? "");
    return url.pathname + url.search;
  };
  await page.goto(RECORDED_PLAYER);
  await page.waitForLoadState("networkidle");
  expect(await canonical()).toBe(RECORDED_PLAYER);

  await page.locator("button[data-day]").first().click();
  await expect(page).toHaveURL(/[?&]game=\d+/);
  await expect.poll(canonical).toBe(RECORDED_PLAYER + new URL(page.url()).search);

  await page.goBack();
  await expect.poll(canonical).toBe(RECORDED_PLAYER);
});

test("검색에 넣지 않는 화면은 noindex이고 대표 주소가 없다", async ({ request }) => {
  for (const path of ["/moves/1"]) {
    const page = await read(request, path);
    expect(page.noindex, path).toBe(true);
    expect(page.canonical, path).toBeNull();
  }
});

test("덜어낸 '내 선수' 화면 주소(/my)는 홈으로 보낸다", async ({ request }) => {
  const res = await request.get("/my", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toBe("/");
});
