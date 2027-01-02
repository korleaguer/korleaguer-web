// '타석 다시 보기'(src/components/player/AtBatReplay.tsx)가 쓰는 그림을 만든다: 구장 배경과 타자 스윙 장면.
// 사진이 아니라 셰이더로 그린 그림이다(lib/park.glsl, lib/batter.glsl). 구단 로고는 넣지 않고 유니폼 색·이름·번호만 쓴다.
//
//   node scripts/atbat/render.mjs            배경과 타자 그림을 모두 다시 만든다(public/atbat/v3)
//   node scripts/atbat/render.mjs bg         배경만
//   node scripts/atbat/render.mjs sf51 plain 그 유니폼의 타자 그림만
//
// GPU가 있는 맥의 Chrome이 필요하다(WebGL2, Playwright가 띄운다). CI에서는 돌리지 않고 만든 그림을 저장소에 둔다.
// 타자 자세(lib/pose.cjs)를 바꿔 그림 상자가 달라지면 아래 BOX와 src/lib/atbat.ts의 BATTER_BOX를 함께 고친다.
import { chromium } from "@playwright/test";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const LIB = resolve(import.meta.dirname, "lib");
const OUT = resolve(import.meta.dirname, "../../public/atbat/v3");
const { pose, ORDER, START, END, SPLIT, MERGE, TAKE_AT, LOW_FEET, HIGH_FEET } = createRequire(import.meta.url)("./lib/pose.cjs");

/**
 * 스윙 장면의 시각: 공이 방망이에 닿는 순간을 0으로 한 실제 초(첫 값 = 준비 자세, 끝 값 = 마무리). src/lib/atbat.ts의 SWING_TIMES와 같아야 한다.
 * 화면이 이웃한 두 장을 겹쳐 잇기 때문에, 두 장 사이에 몸(관절·챙 끝·발끝)이 3px·방망이 끝이 9px 넘게 움직이지 않게 하되 화면 한 장(1/60초)에 지나가는
 * 것보다 촘촘하지는 않게 scripts/atbat/times.mjs가 골랐다(손으로 고치지 않는다). 공이 나는 동안은 화면이 2.7배 느리게 돌아서 그 구간이
 * 실제 시간으로는 더 촘촘하다. 그래서 어느 구간이든 1초에 30장쯤(방망이를 돌리는 동안은 60장)이 지나간다.
 * 자세의 SPLIT·MERGE(높은 공 스윙이 따로인 구간의 양 끝)·TAKE_AT(안 치는 공이 멈추는 때)·0은 꼭 들어 있어야 한다
 */
const SWING_TIMES = [
  -1.15, -1.049, -0.982, -0.952, -0.93, -0.912, -0.896, -0.881, -0.867, -0.853, -0.839, -0.825, -0.811, -0.796, -0.781, -0.765, -0.748, -0.73,
  -0.709, -0.687, -0.663, -0.638, -0.613, -0.586, -0.555, -0.512, -0.46, -0.429, -0.407, -0.387, -0.368, -0.351, -0.334, -0.318, -0.302, -0.286,
  -0.271, -0.255, -0.239, -0.227, -0.219, -0.212, -0.205, -0.199, -0.193, -0.187, -0.181, -0.175, -0.167, -0.161, -0.155, -0.149, -0.143, -0.137,
  -0.131, -0.125, -0.119, -0.113, -0.107, -0.101, -0.095, -0.089, -0.083, -0.077, -0.071, -0.065, -0.059, -0.053, -0.047, -0.041, -0.035, -0.029,
  -0.023, -0.017, -0.011, -0.005, 0, 0.006, 0.012, 0.019, 0.026, 0.034, 0.042, 0.05, 0.059, 0.068, 0.078, 0.088, 0.099, 0.11,
  0.122, 0.134, 0.147, 0.16, 0.174, 0.189, 0.204, 0.219, 0.235, 0.251, 0.267, 0.283, 0.299, 0.315, 0.331, 0.347, 0.363, 0.379,
  0.4,
];
/**
 * 안 치는 공 그림(c)의 진행: 발을 디딘 뒤 공을 눈으로 따라가고(0 → 1), 공이 지나가면 일어서며 앞발을 끌어와 준비 자세로 돌아간다(1 → 2).
 * 0은 스윙의 TAKE_AT 장면, 2는 준비 자세 장면을 그대로 쓴다. 스윙과 같은 기준으로 scripts/atbat/times.mjs가 골랐고,
 * src/lib/atbat.ts의 TAKE_STEPS와 같아야 한다
 */
const TAKE_STEPS = [
  0.095, 0.195, 0.3, 0.415, 0.54, 0.685, 0.86, 1, 1.135, 1.195, 1.245, 1.29, 1.33, 1.365, 1.405, 1.445, 1.485, 1.525,
  1.565, 1.605, 1.645, 1.685, 1.72, 1.755, 1.79, 1.83, 1.885,
];
/** 공 높이(피트) 둘: 낮은 공(a)과 높은 공(b) 스윙. 높은 공 그림은 두 스윙이 다른 구간(SPLIT 뒤 ~ MERGE 앞)만 뽑고, 그 밖은 낮은 공 그림을 함께 쓴다 */
const BALL_HEIGHTS = [LOW_FEET, HIGH_FEET];
/** 카메라: 홈플레이트 뒤 16피트, 높이 2.7피트. 화면 식은 src/components/player/atBatStage.ts의 ZONE_CAMERA와 같다 */
const CAMERA = [0, 2.7, -16];
const FOCAL = 864;
/** 타구 화면 카메라: 홈 뒤 112피트, 높이 58피트. 자리는 그대로 두고 고개와 줌만 움직여서, 그 자리에서 둘러본 그림 두 장이면 된다 */
const LIVE_CAMERA = [0, 58, -112];
/**
 * 파노라마가 덮는 범위: 가로는 가운데에서 좌우로 잰 각도(라디안), 세로는 기울기(높이 ÷ 수평 거리), density는 1라디안이 몇 px인지.
 * wide는 하늘부터 홈플레이트까지 다, far는 줌을 당겼을 때 보이는 외야·관중석만 촘촘하게. src/lib/atbatCamera.ts의 값과 같아야 한다
 */
const PANORAMA_HALF = 1.25;
const PANORAMAS = {
  wide: { top: 1.1, bottom: -0.9, density: 900, quality: 0.8 },
  far: { top: 0.13, bottom: -0.22, density: 1600, quality: 0.72 },
};
/** 타자 그림 한 장이 덮는 상자(홈플레이트 끝을 원점으로 한 화면 좌표 [왼쪽, 위, 오른쪽, 아래]). src/lib/atbat.ts의 BATTER_BOX와 같아야 한다 */
const BOX = [-54, -238, 310, 174];
/**
 * 그림 크기(화면 1px당). 멈춰 보이는 장면은 크게, 움직이는 장면은 작게, 몸이 FAST_BODY px 넘게 번지는 장면은 더 작게 뽑는다.
 * 그렇게 번지는 장면은 방망이를 돌리는 구간이라 한 장이 화면 한 장(1/60초)만 보인다
 */
const SCALE = { still: 2, moving: 1.5, fast: 1.25 };
const FAST_BODY = 3;

const linear = (hex) => [1, 3, 5].map((i) => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));
const kit = (top, pant, cap, sock, glove, pipe, bat, shoe) => ({
  cTop: linear(top),
  cPant: linear(pant),
  cCap: linear(cap),
  cSock: linear(sock),
  cGl: linear(glove),
  cPipe: linear(pipe),
  cBat: linear(bat),
  cShoe: linear(shoe),
  cSkin: linear("#ba8262"),
});

/**
 * 유니폼 한 벌 = 색 + 등 글씨 [이름, 번호, 글자색, 테두리색]. 지금 메이저 팀에 있는 우리 타자와, 그 밖의 모든 타석에 쓰는 이름 없는 한 벌.
 * mirror: 우타자(화면에서 좌우로 뒤집어 그리므로 등 글씨를 미리 뒤집어 둔다). 어느 선수·팀에 어느 벌을 쓰는지는 src/lib/atbat.ts의 UNIFORMS가 정한다
 */
const UNIFORMS = {
  sf51: { kit: kit("#a9adb3", "#a9adb3", "#17181b", "#17181b", "#e8642a", "#17181b", "#2b2422", "#141416"), back: ["LEE", "51", "#17181b", "#e8642a"] },
  sd24: { kit: kit("#4a3326", "#cec5b2", "#34231a", "#33241b", "#ecb432", "#cec5b2", "#b0764a", "#281c16"), back: ["SONG", "24", "#f4b935", ""] },
  // 조명이 색을 밝히므로 파랑·남색은 실제 유니폼 색보다 어둡게 넣는다(그대로 넣으면 등 번호가 하늘색으로 뜬다)
  lad6: { kit: kit("#a9adb3", "#a9adb3", "#0a3572", "#0a3572", "#f2f4f7", "#a9adb3", "#b0764a", "#0f2748"), back: ["KIM", "6", "#052352", ""] },
  det9: { kit: kit("#a9adb3", "#a9adb3", "#0c2340", "#0c2340", "#eceff3", "#0c2340", "#2b2422", "#10182a"), back: ["KIM", "9", "#050f20", "#e56a2a"], mirror: true },
  plain: { kit: kit("#d9dce1", "#d9dce1", "#2b303a", "#2b303a", "#d0d4da", "#d9dce1", "#b0764a", "#1b1d22"), back: ["", "", "#2b303a", ""] },
};
const LIGHTS = ["day", "night"];
/** 관중석 색(선형 RGB). 구장마다 다르지만 한 가지 파란 좌석으로 둔다 */
const SEAT_TONE = { day: [0.05, 0.16, 0.5], night: [0.04, 0.16, 0.55] };

const bytes = (dataUrl) => Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

/** 모든 장면의 관절을 화면에 비춰 그림 상자를 다시 계산한다. BOX와 다르면 멈춘다(자세가 바뀌었는데 화면 쪽 값을 안 고친 것) */
function checkBox() {
  let b = [1e9, 1e9, -1e9, -1e9];
  const see = (joints) => {
    for (const name of ORDER.slice(0, 15)) {
      const [x, y, z] = joints[name];
      const depth = z - CAMERA[2];
      const sx = (x * FOCAL) / depth;
      const sy = ((CAMERA[1] - y) * FOCAL) / depth;
      b = [Math.min(b[0], sx), Math.min(b[1], sy), Math.max(b[2], sx), Math.max(b[3], sy)];
    }
  };
  for (const height of BALL_HEIGHTS) for (let t = START; t <= END; t += 0.005) see(pose(t, height));
  for (let take = 0; take <= 2; take += 0.05) see(pose(0, LOW_FEET, undefined, take));
  // 크기를 4의 배수로 맞춘다(1.25배·1.5배로 뽑아도 픽셀이 딱 떨어지게)
  const snap = (low, high) => [Math.floor(low), Math.floor(low) + Math.ceil((high - Math.floor(low)) / 4) * 4];
  const [left, right] = snap(b[0] - 26, b[2] + 26);
  const [top, bottom] = snap(b[1] - 30, b[3] + 30);
  const box = [left, top, right, bottom];
  if (box.join() !== BOX.join()) throw new Error(`그림 상자가 달라졌다: ${box} (BOX와 src/lib/atbat.ts의 BATTER_BOX를 고친다)`);
  for (const must of [START, SPLIT, MERGE, TAKE_AT, 0, END]) if (!SWING_TIMES.includes(must)) throw new Error(`SWING_TIMES에 ${must}가 없다`);
}

async function renderBackgrounds(page) {
  const shader = await readFile(join(LIB, "park.glsl"), "utf8");
  for (const light of LIGHTS) {
    const common = { night: light === "night" ? 1 : 0, tone: SEAT_TONE[light], k: 2, tilt: 0 };
    // 타자 뒤에서 본 구장(780×380). 초점을 홈플레이트에 두고 관중석을 흐린다
    const zone = await page.evaluate(
      ([f, u]) => shoot(f, 780 * 2, 380 * 2, 320, u, { type: "image/jpeg", q: 0.8 }),
      [shader, { ...common, ap: 0.2, focus: 16.8, cam: CAMERA, org: [390, 212], F: FOCAL }],
    );
    await writeFile(join(OUT, `bg-${light}.jpg`), bytes(zone));
    // 홈 뒤 높은 자리에서 둘러본 구장(타구 화면의 파노라마 두 장)
    const sizes = [];
    for (const [name, p] of Object.entries(PANORAMAS)) {
      const width = Math.round(PANORAMA_HALF * 2 * p.density);
      const height = Math.round((p.top - p.bottom) * p.density);
      const shot = await page.evaluate(
        ([f, u, w, h, q]) => shoot(f, w, h, 48, u, { type: "image/webp", q }),
        [shader, { ...common, k: 1, ap: 0, focus: 300, pano: 1, cam: LIVE_CAMERA, org: [PANORAMA_HALF * p.density, p.top * p.density], F: p.density }, width, height, p.quality],
      );
      await writeFile(join(OUT, `${name}-${light}.webp`), bytes(shot));
      sizes.push(`${name} ${width}×${height} ${(shot.length * 0.75) >> 10}KB`);
    }
    console.log(`배경 ${light}: ${[`${(zone.length * 0.75) >> 10}KB`, ...sizes].join(", ")}`);
  }
}

async function renderBatter(page, name) {
  const shader = await readFile(join(LIB, "batter.glsl"), "utf8");
  const { kit: colors, back, mirror = false } = UNIFORMS[name];
  const width = BOX[2] - BOX[0];
  const height = BOX[3] - BOX[1];
  for (const light of LIGHTS) {
    const dir = join(OUT, `${name}-${light}`);
    // 장면 수가 줄었을 때 옛 그림이 남지 않게 비우고 뽑는다
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    let total = 0;
    /** 한 장: 번짐만큼 앞뒤 자세를 겹쳐 뽑는다(번짐 0 = 멈춘 장면) */
    const shot = async (file, jointsAt, blur) => {
      // 번지는 동안 관절이 화면에서 간 길이: 몸에서 가장 많이 간 관절과 방망이 끝(ORDER의 15번째)
      const seen = Array.from({ length: 17 }, (_, n) => jointsAt((n / 16 - 0.5) * blur).slice(0, 15).map(([x, y, z]) => [(x * FOCAL) / (z - CAMERA[2]), (y * FOCAL) / (z - CAMERA[2])]));
      const travel = seen[0].map((_, joint) => seen.slice(1).reduce((sum, at, n) => sum + Math.hypot(at[joint][0] - seen[n][joint][0], at[joint][1] - seen[n][joint][1]), 0));
      const body = Math.max(...travel.slice(0, 14));
      const scale = blur === 0 ? SCALE.still : body > FAST_BODY ? SCALE.fast : SCALE.moving;
      // 겹치는 횟수: 가장 많이 간 곳 1px에 한 번(모자라면 방망이나 다리가 빗살처럼 갈라져 보인다)
      const samples = Math.min(200, Math.max(8, Math.ceil(Math.max(...travel) * scale)));
      const per = Array.from({ length: samples }, (_, s) => jointsAt(((s + 0.5) / samples - 0.5) * blur));
      const image = await page.evaluate(
        ([f, per, u, backText, mirror, w, h]) => shoot(f, w, h, per.length, { ...u, J: per[0] }, { tile: 240, q: 0.78, tex: back(...backText, mirror), per }),
        [shader, per, { ...colors, org: [-BOX[0], -BOX[1]], k: scale, F: FOCAL, night: light === "night" ? 1 : 0, sh: 1, flap: 1, cam: CAMERA }, back, mirror, width * scale, height * scale],
      );
      await writeFile(join(dir, file), bytes(image));
      total += image.length;
    };
    const joints = (p) => ORDER.map((key) => p[key]);
    const last = SWING_TIMES.length - 1;
    for (const [variant, ballHeight] of BALL_HEIGHTS.entries()) {
      for (const [index, time] of SWING_TIMES.entries()) {
        if (variant === 1 && (time <= SPLIT || time >= MERGE)) continue;
        // 준비 자세와 마무리는 멈춰 보이므로 또렷하게, 그 사이는 이웃 장면과의 간격만큼 번지게 뽑는다
        const blur = index === 0 || index === last ? 0 : (SWING_TIMES[index + 1] - SWING_TIMES[index - 1]) * 0.3;
        const at = (shift) => joints(pose(Math.min(END, Math.max(START, time + shift)), ballHeight));
        await shot(`${variant === 0 ? "a" : "b"}${String(index).padStart(3, "0")}.webp`, at, blur);
      }
    }
    const around = [0, ...TAKE_STEPS, 2];
    for (const [index, step] of TAKE_STEPS.entries()) {
      // 공을 끝까지 따라간 자세(1)는 잠깐 멈춰 보이므로 또렷하게, 그 밖은 스윙처럼 이웃 장면과의 간격만큼 번지게 뽑는다
      const at = (shift) => joints(pose(0, LOW_FEET, undefined, Math.min(2, Math.max(0, step + shift))));
      await shot(`c${String(index).padStart(3, "0")}.webp`, at, step === 1 ? 0 : (around[index + 2] - around[index]) * 0.3);
    }
    // 이 폴더를 어떤 장면 값으로 뽑았는지 남긴다. 화면 쪽 값과 다르면(값만 바꾸고 이 벌을 다시 안 뽑았으면) e2e/atbat-path.spec.ts가 잡는다
    await writeFile(join(dir, "scenes.json"), JSON.stringify({ swingTimes: SWING_TIMES, takeSteps: TAKE_STEPS, box: BOX, split: SPLIT, merge: MERGE, takeAt: TAKE_AT }));
    console.log(`타자 ${name}-${light}: ${((total * 0.75) / 1024) | 0}KB`);
  }
}

checkBox();
const wanted = process.argv.slice(2);
const names = wanted.filter((w) => w !== "bg");
for (const n of names) if (!UNIFORMS[n]) throw new Error(`모르는 유니폼: ${n} (${Object.keys(UNIFORMS).join(", ")})`);
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error(e.message));
await page.setContent("<body></body>");
for (const file of ["shoot.js", "back.js"]) await page.addScriptTag({ path: join(LIB, file) });
console.time("그림");
if (wanted.length === 0 || wanted.includes("bg")) await renderBackgrounds(page);
for (const name of wanted.length === 0 ? Object.keys(UNIFORMS) : names) await renderBatter(page, name);
console.timeEnd("그림");
await browser.close();
