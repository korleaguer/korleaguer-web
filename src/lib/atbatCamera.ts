// 타석 다시 보기의 타구 화면 카메라(components/player/atBatStage.ts가 쓴다). 화면 없는 계산만 둔다.
// 중계처럼 홈 뒤 높은 자리에 가만히 서서 고개와 줌만 움직인다. 자리가 그대로라 구장은 그 자리에서 둘러본 그림(파노라마)을
// 고개와 줌에 맞춰 잘라 펴면 된다(scripts/atbat/render.mjs). 단위는 피트와 초, 각도는 라디안이다
import type { HitPath, Vec3 } from "./atbat";

/** 카메라 자리: 홈플레이트 뒤 112피트, 높이 58피트. scripts/atbat/render.mjs의 LIVE_CAMERA와 같아야 그림과 공이 맞는다 */
const HEIGHT = 58;
const BACK = 112;

/** 카메라가 보는 방향과 줌. hy는 지평선이 놓인 화면 높이(px)라, 고개를 들수록 커진다 */
export type LiveCamera = { focal: number; yaw: number; hy: number };

/** 화면 x, y와 그 거리의 배율(1피트가 몇 px인지) */
type Point = [number, number, number];

/** 그 카메라로 본 자리. width는 무대 폭(px) */
export function liveProject(camera: LiveCamera, width: number): (x: number, height: number, depth: number) => Point {
  const sin = Math.sin(camera.yaw);
  const cos = Math.cos(camera.yaw);
  return (x, height, depth) => {
    const ahead = x * sin + (depth + BACK) * cos;
    const scale = camera.focal / ahead;
    return [width / 2 + (x * cos - (depth + BACK) * sin) * scale, camera.hy + (HEIGHT - height) * scale, scale];
  };
}

/**
 * 타구 곡선의 높이 배율. hitPath의 곡선은 위에서 내려다볼 때 휘어 보이도록 실제보다 높게 잡은 어림이라, 낮은 자리에서 그대로 그리면
 * 공이 너무 높이 솟는다. 맞은 높이에서 떠나 같은 자리에 떨어지는 것은 그대로다
 */
export const LIVE_LIFT = 0.75;
export function drawnAt(hit: HitPath, u: number, lift: number): Vec3 {
  const [x, height, depth] = hit.at(u);
  return [x, height * lift + hit.at(0)[1] * (1 - lift) * (1 - u), depth];
}

/**
 * 파노라마 그림이 덮는 범위: 가로는 가운데에서 좌우로 잰 각도(라디안), 세로는 기울기(높이 ÷ 수평 거리), density는 1라디안이 몇 px인지.
 * scripts/atbat/render.mjs의 PANORAMA_HALF·PANORAMAS와 같아야 한다
 */
export const PANORAMA_HALF = 1.25;
export const PANORAMAS = {
  wide: { top: 1.1, bottom: -0.9, density: 900 },
  far: { top: 0.13, bottom: -0.22, density: 1600 },
} as const;

/** 타구가 끝까지 간 뒤 이만큼(초) 있다가 타구 길 전체가 보이게 물러난다 */
const PULL_AFTER = 0.9;
/** 물러나기까지 다 끝나는 데 걸리는 시간(초). 그 뒤로 카메라는 멈춰 있다 */
const SETTLE = 4;
/** 공을 따라가는 동안의 줌(px): 처음과, 타구가 끝나는 자리로 당겼을 때의 가장 가까운 쪽 */
const WIDE = 430;
const CLOSEST = 1350;
/** 공을 따라갈 때 화면에서 공과 타구가 끝나는 자리의 가운데가 놓이는 높이(px) */
const CENTER_Y = 168;
/** 공이 그 가운데보다 이만큼(px) 넘게 위로 가지 않게 고개를 든다 */
const ABOVE_CENTER = 110;
/** 물러난 화면에서 땅(홈플레이트)이 놓이는 높이와, 땅부터 타구 꼭대기까지 쓰는 높이(px) */
const GROUND_Y = 312;
const GROUND_TO_TOP = 280;
const WIDEST_PLATE = 216;
const STEP = 1 / 60;

const clamp = (t: number, low = 0, high = 1) => Math.min(high, Math.max(low, t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoother = (t: number) => {
  const c = clamp(t);
  return c * c * c * (c * (6 * c - 15) + 10);
};

/** 카메라에서 본 좌우 각도와 기울기(높이 차 ÷ 수평 거리) */
function seen([x, height, depth]: Vec3) {
  const distance = Math.hypot(x, depth + BACK);
  return { side: Math.atan2(x, depth + BACK), up: (height - HEIGHT) / distance, distance };
}

/** 목표를 부드럽게 뒤쫓는 값(넘치지 않고 멈추는 스프링). 카메라맨처럼 갑자기 움직이거나 멈추지 않게 한다 */
class Follow {
  private speed = 0;
  constructor(public value: number) {}
  toward(goal: number, quick: number) {
    this.speed += (quick * quick * (goal - this.value) - 2 * quick * this.speed) * STEP;
    this.value += this.speed * STEP;
  }
}

/**
 * 맞은 뒤 시각(초)마다 카메라가 보는 곳. 공과 타구가 끝나는 자리를 함께 담다가 끝나는 자리로 당기고, 타구가 끝까지 간 뒤에는 홈부터 타구 길 전체가 보이게 물러난다.
 * flown은 맞은 뒤 시각에 공이 간 만큼(0~1), land는 공이 끝에 닿는 시각, width는 무대 폭(px)이다.
 * 앞 장면에 기대는 움직임이라 60분의 1초마다 미리 계산해 두고, 그 사이는 이어 쓴다
 */
export function liveTrack(hit: HitPath, flown: (after: number) => number, land: number, width: number): (after: number) => LiveCamera {
  const end = seen(drawnAt(hit, 1, LIVE_LIFT));
  // 물러난 화면이 담을 위 끝과 아래 끝(기울기). 홈플레이트와 타구 길 전체다
  let top = 0;
  let bottom = HEIGHT / BACK;
  for (let n = 0; n <= 40; n++) {
    const at = drawnAt(hit, n / 40, LIVE_LIFT);
    const ahead = at[2] + BACK;
    top = Math.max(top, (at[1] - HEIGHT) / ahead);
    bottom = Math.max(bottom, HEIGHT / ahead);
  }
  const pulled = Math.min(WIDEST_PLATE / bottom, GROUND_TO_TOP / (bottom + top));
  const closest = clamp(2.7 * end.distance, 700, CLOSEST);

  const track: LiveCamera[] = [];
  let yaw: Follow | null = null;
  let tilt: Follow | null = null;
  let zoom: Follow | null = null;
  for (let t = 0; t <= land + PULL_AFTER + SETTLE; t += STEP) {
    // 사람은 공이 갈 곳을 조금 먼저 본다
    const u = flown(t + 0.22);
    const ball = seen(drawnAt(hit, u, LIVE_LIFT));
    let side = mix(ball.side, end.side, mix(0.45, 1, smoother(u)));
    let focal = Math.max(
      WIDE,
      Math.min(closest, (width * 0.37) / Math.max(0.02, Math.abs(ball.side - side), Math.abs(end.side - side)), 205 / Math.max(0.05, Math.abs(ball.up - end.up))),
    );
    let up = (ball.up + end.up) / 2 + (22 / focal) * smoother((u - 0.5) / 0.5);
    // 홈 근처에 아주 높이 뜬 공은 타구가 끝나는 자리와 한 화면에 담기지 않는다. 그때는 공을 놓치지 않는 쪽으로 고개를 든다
    const lowest = ball.up - ABOVE_CENTER / focal;
    let quickTilt = 4.2;
    if (lowest > up) {
      up = lowest;
      quickTilt = 9;
    }
    let quick = 4.2;
    let quickZoom = 2.3;
    if (t > land + PULL_AFTER) {
      focal = pulled;
      up = (GROUND_Y - CENTER_Y) / pulled - bottom;
      side = end.side * 0.5;
      quick = quickTilt = quickZoom = 3.2;
    }
    yaw ??= new Follow(side * 0.75);
    tilt ??= new Follow(up);
    zoom ??= new Follow(Math.log(WIDE));
    yaw.toward(side, quick);
    tilt.toward(up, quickTilt);
    zoom.toward(Math.log(focal), quickZoom);
    const f = Math.exp(zoom.value);
    track.push({ focal: f, yaw: yaw.value, hy: CENTER_Y + tilt.value * f });
  }
  return (after) => {
    const at = clamp(after / STEP, 0, track.length - 1);
    const from = track[Math.floor(at)];
    const to = track[Math.ceil(at)];
    const t = at % 1;
    return { focal: mix(from.focal, to.focal, t), yaw: mix(from.yaw, to.yaw, t), hy: mix(from.hy, to.hy, t) };
  };
}
