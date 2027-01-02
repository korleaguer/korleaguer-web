// 타자 그림을 뽑을 장면의 시각(SWING_TIMES)과 지켜보는 그림의 진행(TAKE_STEPS)을 고른다.
// 자세(lib/pose.cjs)나 화면의 빠르기(atBatStage.ts의 SLOW·RELEASE·던지기 전 뜸)를 바꿨으면 다시 돌려, 나온 값을 render.mjs와
// src/lib/atbat.ts에 똑같이 넣고 그림을 다시 뽑는다. 공이 닿는 순간 방망이의 자리(CONTACT_BATS)도 여기서 낸다: 화면이 두 스윙 가운데
// 어느 쪽을 쓸지 고를 때 보는 값이라, 자세나 카메라를 바꿨으면 src/lib/atbat.ts에 다시 넣는다(그림은 그대로다).
//
//   node scripts/atbat/times.mjs            고른 값을 찍는다
//   node scripts/atbat/times.mjs --check    두 파일에 든 값이 지금 고른 값과 같은지 본다(다르면 실패. e2e/atbat-path.spec.ts가 돌린다)
//
// 기준: 화면이 이웃한 두 장을 겹쳐 이으므로, 두 장 사이에 몸(관절·챙 끝·발끝)이 BODY px·방망이 끝이 BAT px 넘게 가지 않게 한다(화면 1배 기준).
// 다만 화면 한 장(1/60초)에 지나가는 것보다 촘촘하게는 뽑지 않는다(뽑아도 건너뛴다). 화면은 공이 나는 동안 SLOW배 느리게 돌기 때문에
// 그 구간은 실제 시간으로는 더 촘촘해야 한다. 실제 빠르기 기준으로만 고르면 발을 내딛는 구간이 1초에 9장이 되어 버벅여 보인다(#662)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const { pose, ORDER, START, END, SPLIT, MERGE, TAKE_AT, LOW_FEET, HIGH_FEET } = createRequire(import.meta.url)("./lib/pose.cjs");

const BODY = 3;
const BAT = 9;
const read = (path) => readFileSync(resolve(import.meta.dirname, "../..", path), "utf8");
/** 화면의 빠르기는 화면 코드에서 읽는다: 느린 화면 배율, 닿은 뒤 풀리는 시간, 던지기 전 뜸(둘 가운데 긴 쪽이 더 느리게 돈다) */
const stage = read("src/components/player/atBatStage.ts");
const found = (pattern) => {
  const match = pattern.exec(stage);
  if (!match) throw new Error(`atBatStage.ts에서 ${pattern}을 찾지 못했다(이름이 바뀌었으면 이 스크립트도 고친다)`);
  return match.slice(1).map(Number);
};
const [SLOW] = found(/^const SLOW = ([\d.]+);$/m);
const [RELEASE] = found(/^const RELEASE = ([\d.]+);$/m);
const WIND = Math.max(...found(/const wind = .*\? ([\d.]+) : ([\d.]+);/));
/**
 * 공이 손을 떠나 홈플레이트까지 오는 시간(초)의 범위. 느린 공일수록 느린 화면이 일찍 시작된다.
 * 2026 시즌 이정후·김하성 타석의 공 2,793개는 0.36~0.54초이고, 야수가 마운드에 올라 던진 공 5개(0.2%)만 0.69~0.98초였다
 */
const PLATE_TIMES = [0.36, 0.4, 0.44, 0.48, 0.52, 0.56, 0.6, 0.64, 0.68, 0.72, 0.76, 0.8, 0.84, 0.88, 0.92, 0.96, 1.0];
/** 카메라. render.mjs의 CAMERA·FOCAL과 같다 */
const CAMERA = [0, 2.7, -16];
const FOCAL = 864;
const FRAME = 1 / 60;

/** 던지기 전 구간에서 스윙 시각 t를 지날 때의 빠르기(실제 = 1). atBatStage.ts의 frame()과 같은 3차식이다 */
function windRate(t, plateTime) {
  const span = -plateTime - START;
  const m = WIND / SLOW / span;
  let low = 0;
  let high = 1;
  for (let n = 0; n < 40; n++) {
    const p = (low + high) / 2;
    if (START + span * ((3 - m) * p * p + (m - 2) * p * p * p) < t) low = p;
    else high = p;
  }
  const p = (low + high) / 2;
  return (span / WIND) * ((6 - 2 * m) * p + (3 * m - 6) * p * p);
}

/** 화면이 스윙 시각 t를 지날 때의 빠르기 가운데 가장 느린 경우 */
function rate(t) {
  if (t >= 0) {
    // 닿은 뒤: RELEASE초에 걸쳐 1/SLOW에서 1로 풀린다
    const a = (1 - 1 / SLOW) / (2 * RELEASE);
    const b = 1 / SLOW;
    const after = Math.min(RELEASE, (-b + Math.sqrt(b * b + 4 * a * t)) / (2 * a));
    return b + (1 - b) * (after / RELEASE);
  }
  return Math.min(...PLATE_TIMES.map((plateTime) => (t >= -plateTime ? 1 / SLOW : windRate(t, plateTime))));
}

const onScreen = ([x, y, z]) => [(x * FOCAL) / (z - CAMERA[2]), ((CAMERA[1] - y) * FOCAL) / (z - CAMERA[2])];
/** 관절에서 방향 값 쪽으로 뻗은 끝: 헬멧 챙 끝은 머리에서 0.65피트 앞, 발끝은 발목에서 0.67피트 앞이다(lib/batter.glsl의 치수) */
const BRIM = 0.65;
const TOE = 0.67;
function tip(from, toward, length) {
  const size = Math.hypot(...toward);
  return from.map((value, axis) => value + (toward[axis] / size) * length);
}
/**
 * 화면에서 움직임을 재는 점들: 몸의 관절 14개(ORDER의 앞 14개), 챙 끝, 두 발끝, 그리고 맨 끝에 방망이 끝.
 * 고개만 돌리거나(안 치는 공을 눈으로 따라갈 때) 발만 도는 구간은 관절이 거의 안 움직여서, 끝점을 함께 재지 않으면 성기게 뽑힌다
 */
const points = (p) => [...ORDER.slice(0, 14).map((joint) => p[joint]), tip(p.hd, p.hf, BRIM), tip(p.lF, p.fl, TOE), tip(p.rF, p.fr, TOE), p.b];
/** 두 자세 사이에 몸에서 가장 많이 간 점과 방망이 끝이 화면에서 간 길이 */
function moved(poseAt, from, to, unit) {
  const steps = Math.max(1, Math.round((to - from) / unit));
  let before = points(poseAt(from)).map(onScreen);
  const path = before.map(() => 0);
  for (let n = 1; n <= steps; n++) {
    const now = points(poseAt(from + ((to - from) * n) / steps)).map(onScreen);
    now.forEach(([x, y], j) => (path[j] += Math.hypot(x - before[j][0], y - before[j][1])));
    before = now;
  }
  return [Math.max(...path.slice(0, -1)), path[path.length - 1]];
}
const round = (t) => Math.round(t * 1000) / 1000;

/** from에서 시작해, 기준을 넘지 않는 가장 먼 다음 값을 unit 단위로 찾는다. floor보다 가까운 값은 기준을 넘어도 고르지 않는다 */
function next(poseAts, from, end, unit, floor) {
  let to = from + unit;
  while (to + unit <= end + 1e-9) {
    const over = poseAts.some((poseAt) => {
      const [body, bat] = moved(poseAt, from, to + unit, unit);
      return body > BODY || bat > BAT;
    });
    if (over && to + unit - from > floor) break;
    to += unit;
  }
  return round(to);
}

/** 꼭 들어가야 하는 시각: 높은 공 스윙이 따로인 구간의 양 끝(SPLIT·MERGE), 안 치는 공이 멈추는 때(TAKE_AT = SPLIT), 닿는 순간, 마무리 */
const MUST = [SPLIT, 0, MERGE, END];
const swings = [LOW_FEET, HIGH_FEET].map((height) => (t) => pose(t, height));
const swingTimes = [START];
for (let t = START; t < END - 1e-9; ) {
  const floor = rate(t) * FRAME;
  let to = next(swings, t, END, 0.001, floor);
  const stop = MUST.find((must) => must > t + 1e-9 && must <= to + 1e-9);
  const ahead = MUST.find((must) => must > to + 1e-9);
  // 꼭 들어가야 하는 시각을 넘지 않고, 그 바로 앞에 화면 반 장보다 짧은 조각이 남으면 그 시각으로 건너뛴다
  if (stop !== undefined) to = stop;
  else if (ahead !== undefined && ahead - to < floor / 2) to = ahead;
  swingTimes.push(to);
  t = to;
}

/** 지켜보는 진행 k를 지날 때의 빠르기(1초에 얼마나 가나). 0 → 1은 공이 오는 동안 1 - s², 1 → 2는 0.6초에 걸친 ease다(atBatStage.ts의 frame()) */
function takeRate(k) {
  if (k < 1) return (2 * Math.sqrt(1 - k)) / (-TAKE_AT * SLOW);
  let low = 0;
  let high = 1;
  for (let n = 0; n < 40; n++) {
    const x = (low + high) / 2;
    if (x * x * (3 - 2 * x) < k - 1) low = x;
    else high = x;
  }
  const x = (low + high) / 2;
  return (6 * x * (1 - x)) / 0.6;
}
const watching = [(k) => pose(0, LOW_FEET, undefined, k)];
const takeSteps = [];
for (let k = 0; ; ) {
  // 0과 2는 스윙 그림(디딘 장면·준비 자세)을 그대로 쓰고, 1(공을 끝까지 따라간 자세)은 꼭 넣는다
  let to = next(watching, k, k < 1 ? 1 : 2, 0.005, Math.max(0.01, takeRate(k) * FRAME));
  // 1과 2 바로 앞에 남는 짧은 조각은 두지 않는다
  if (k < 1 && to > 0.9) to = 1;
  if (to > 1.95) break;
  takeSteps.push(to);
  k = to;
}

/**
 * 공이 닿는 순간(0) 방망이의 양 끝을, 카메라에서 보이는 그대로 홈플레이트 앞 끝(17인치) 면에 옮긴 [옆, 높이](피트).
 * 공이 닿는 자리와 같은 면이라 화면 식 없이 거리를 견줄 수 있다. 손잡이(a)에서 끝(b)까지 가운데 손이 쥔 쪽 GRIP은 뺀다
 */
const PLATE_FRONT = 17 / 12;
const GRIP = 0.35;
const onPlate = ([x, y, z]) => {
  const scale = (PLATE_FRONT - CAMERA[2]) / (z - CAMERA[2]);
  return [x * scale, CAMERA[1] - (CAMERA[1] - y) * scale];
};
const contactBat = (height) => {
  const { a, b } = pose(0, height);
  const [knob, end] = [onPlate(a), onPlate(b)];
  const from = knob.map((value, axis) => value + (end[axis] - value) * GRIP);
  return `[[${from.map((value) => +value.toFixed(3)).join(", ")}], [${end.map((value) => +value.toFixed(3)).join(", ")}]]`;
};
const contactBats = `const CONTACT_BATS = {\n  low: ${contactBat(LOW_FEET)},\n  high: ${contactBat(HIGH_FEET)},\n} as const;`;

const shared = swingTimes.filter((t) => t <= SPLIT || t >= MERGE).length;
const lines = (values) => {
  const rows = [];
  for (let n = 0; n < values.length; n += 18) rows.push(`  ${values.slice(n, n + 18).join(", ")},`);
  return rows.join("\n");
};
if (process.argv.includes("--check")) {
  const stale = ["scripts/atbat/render.mjs", "src/lib/atbat.ts"].filter((path) => {
    const source = read(path);
    const listed = (name) => JSON.parse(`[${new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(source)?.[1].replace(/,\s*$/, "") ?? ""}]`);
    return JSON.stringify(listed("SWING_TIMES")) !== JSON.stringify(swingTimes) || JSON.stringify(listed("TAKE_STEPS")) !== JSON.stringify(takeSteps);
  });
  if (stale.length > 0) {
    console.error(`장면 값이 지금 자세·화면 빠르기로 고른 값과 다르다: ${stale.join(", ")}. node scripts/atbat/times.mjs가 찍는 값을 넣고 그림을 다시 뽑는다`);
    process.exit(1);
  }
  if (!read("src/lib/atbat.ts").includes(contactBats)) {
    console.error(`닿는 순간 방망이 자리가 지금 자세와 다르다: src/lib/atbat.ts의 CONTACT_BATS에 node scripts/atbat/times.mjs가 찍는 값을 넣는다`);
    process.exit(1);
  }
} else {
  console.log(`const SWING_TIMES = [\n${lines(swingTimes)}\n];`);
  console.log(`const TAKE_STEPS = [\n${lines(takeSteps)}\n];`);
  console.log(contactBats);
  console.log(
    `// 낮은 공 ${swingTimes.length}장 · 높은 공에서 달라지는 구간 ${swingTimes.length - shared}장 · 지켜보기 ${takeSteps.length}장 = 한 벌에 ${swingTimes.length * 2 - shared + takeSteps.length}장`,
  );
}
