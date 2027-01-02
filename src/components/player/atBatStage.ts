// 타석 다시 보기의 무대(AtBatReplay가 쓴다). 캔버스 두 장에 그리고 시간을 돌린다: 타자 뒤에서 본 투구 화면과, 홈 뒤 높은 자리에서 공을 따라가는 타구 화면.
// 구장과 타자는 미리 만든 그림(public/atbat/v3, scripts/atbat/render.mjs)이고 스트라이크존·공·궤적·번호만 그때그때 그린다.
// 타구 화면의 구장은 atBatPark.ts가 아래 캔버스에 따로 그린다. React 없이 돌고, 글자 판(점수·볼카운트·판정)에 필요한 상태만 onChange로 알린다
import {
  BATTER_BOX,
  SWING_TIMES,
  TAKE_FRAME,
  TAKE_STEPS,
  batterArtOf,
  batterPick,
  batterUrl,
  carryOf,
  fenceAt,
  hitPath,
  hitSeconds,
  parkUrl,
  pitchPath,
  type BatterArt,
  type Light,
  type PitchKind,
  type ReplayAtBat,
  type Vec3,
} from "@/lib/atbat";
import { LIVE_LIFT, drawnAt, liveProject, liveTrack, type LiveCamera } from "@/lib/atbatCamera";
import { createPark, drawStrips, watchPark, type PanoramaView } from "./atBatPark";

/** 무대 높이(px). 그림 크기에 맞춘 값이라 글자 크기 설정을 따라 커지지 않는다 */
export const STAGE_HEIGHT = 340;

/** 번호 원 색과 그 위 글자색. 글자와 대비 4.5:1을 넘긴다(글자 판·공 목록의 번호 원도 같은 색) */
export const KIND_COLOR: Record<PitchKind, string> = { ball: "#0e8743", strike: "#f5b301", reach: "#1f6be6", out: "#d63a40" };
export const KIND_INK: Record<PitchKind, string> = { ball: "#ffffff", strike: "#221900", reach: "#ffffff", out: "#ffffff" };
/** 궤적 띠 색. 어두운 구장 위에 반투명으로 얹어 번호 원보다 밝게 쓴다 */
const TRAIL_COLOR: Record<PitchKind, string> = { ball: "#13a455", strike: "#f5b301", reach: "#2f7bff", out: "#e5484d" };

/** 투구 화면 카메라: 홈플레이트 뒤 16피트, 높이 2.7피트. scripts/atbat/render.mjs의 CAMERA·FOCAL과 같아야 그림과 공이 맞는다 */
const ZONE_CAMERA = { height: 2.7, back: 16, focal: 864 };
const ZONE_SCALE = 0.895;
/** 배경 그림 크기와, 그림 안에서 홈플레이트 끝이 놓인 자리 */
const ZONE_ART = { width: 780, height: 380, x: 390, y: 212 };
/** 스트라이크존 가로 절반(피트): 홈플레이트 17인치 + 공 지름 */
const ZONE_HALF_WIDTH = 0.83;
const PLATE_FRONT = 17 / 12;
/** 존 높이를 모를 때(궤적이 없는 타석) */
const DEFAULT_ZONE = { top: 3.4, bottom: 1.6 };
/**
 * 공이 날아오는 시간을 실제의 2.7배로 늘려 보인다(약 0.4초 → 1.1초). 타자 그림을 어느 순간마다 뽑을지가 이 값과 RELEASE·던지기 전 뜸에
 * 달려 있어서, 바꾸면 scripts/atbat/times.mjs로 장면을 다시 고르고 그림을 다시 뽑는다(e2e/atbat-path.spec.ts가 잡는다)
 */
const SLOW = 2.7;
/** 궤적이 없는 공은 날아오는 장면 없이 판정만 보인다 */
const NO_FLIGHT_SECONDS = 0.12;
/** 맞은 뒤 투구 화면에 그대로 머무는 시간(초). 실제 중계도 0.6~1초 뒤에 높은 카메라로 바꾼다 */
export const HOLD = 0.72;
/** 맞은 공에 눈이 가게 스트라이크 존·지난 공 자리를 걷어내는 시간(초) */
const CLEAR = 0.3;
/** 타구가 끝까지 간 뒤 타구 화면에 머무는 시간(초). 타구 길 전체가 보이게 물러나는 시간까지다 */
export const AFTERMATH = 3.1;
/** 투구 화면에서 맞은 공의 높이 배율(LIVE_LIFT와 같은 까닭. 더 낮은 자리라 더 낮춘다) */
const ZONE_LIFT = 0.6;
/** 스윙 시각(실제 초, 공이 닿는 순간 = 0)의 처음(준비 자세)과 끝(마무리), 안 치는 공이 멈추는 때(앞발을 디딘 때) */
const STANCE = SWING_TIMES[0];
const FINISH = SWING_TIMES[SWING_TIMES.length - 1];
const TAKE_AT = SWING_TIMES[TAKE_FRAME];
/** 공이 닿은 뒤 느린 화면이 실제 빠르기로 풀리는 데 걸리는 시간(초) */
const RELEASE = 0.35;
/** 방망이를 낸 다음 공으로 넘어갈 때 마무리 자세가 준비 자세로 겹쳐 바뀌는 시간(초) */
const RESET = 0.22;
const FONT = '"Pretendard Variable", Pretendard, -apple-system, system-ui, sans-serif';

export type StageView = "zone" | "field";

/** 글자 판과 공 목록이 따라가는 상태 */
export type StageState = {
  /** 지금 공 번호(0부터). 공이 없는 타석은 -1 */
  pitch: number;
  /** 그 공이 홈플레이트에 닿았는지(판정을 보인다) */
  arrived: boolean;
  /** 첫 공부터 이어 보는 중인지(아직 안 던진 공은 목록에서 가린다) */
  chain: boolean;
  /** 타석 결과 글자를 보일지 */
  call: boolean;
  /** 다 보고 멈췄는지 */
  stopped: boolean;
  /** 멈춘 뒤 보이는 화면 */
  view: StageView;
};

export const INITIAL_STAGE: StageState = { pitch: 0, arrived: false, chain: true, call: false, stopped: false, view: "zone" };

export type Stage = {
  /** 그 공부터 다시 던진다. chain이면 마지막 공(과 타구)까지 이어 보인다 */
  play: (pitch: number, chain: boolean) => void;
  /** 다 본 뒤 투구 화면·타구 화면을 골라 본다 */
  show: (view: StageView) => void;
  /** 무대 폭이 바뀌었을 때 */
  resize: () => void;
  /** 늦게 받은 그림을 멈춘 화면에 다시 그린다 */
  redraw: () => void;
  /** 영상이 무대를 덮는 동안 멈춘다 */
  pause: () => void;
  resume: () => void;
  destroy: () => void;
};

type Options = {
  zone: HTMLCanvasElement;
  field: HTMLCanvasElement;
  /** 타구 화면의 구장(field 아래에 깔린 캔버스) */
  park: HTMLCanvasElement;
  /** 타구 화면을 감싼 층. 투명도로 투구 화면과 바꾼다 */
  fieldLayer: HTMLElement;
  atBat: ReplayAtBat;
  bats: "L" | "R";
  uniform: string;
  light: Light;
  /** 홈런을 축하 연출(금색 타구 길 · 큰 착지 고리 · 관중석 불빛)로 그릴지. 투수가 맞은 홈런은 꾸미지 않는다(UX-DIRECTION §3 분위기) */
  celebrate: boolean;
  /** 동작 줄이기: 움직임 없이 결과 장면만 그린다 */
  calm: boolean;
  onChange: (state: StageState) => void;
};

/** 화면 x, y와 그 거리의 배율(1피트가 몇 px인지) */
type Point = [number, number, number];
type Project = (x: number, height: number, depth: number) => Point;
type Layer = { width: number; scale: number; cx: number; hy: number; flip: boolean };

type Scene = {
  /** 지금 공(없으면 -1) */
  i: number;
  now: number;
  /** 공이 온 만큼(0 = 손, 1 = 홈플레이트) */
  u: number;
  /** 홈플레이트에 닿은 뒤 지난 시간(초). 닿기 전은 음수 */
  after: number;
  /** 스윙 시각(실제 초, 공이 닿는 순간 = 0. SWING_TIMES의 범위) */
  swing: number;
  /** 안 치는 공: 앞발을 디딘 뒤 공을 눈으로 따라간 만큼(0~1)과, 그 뒤 준비 자세로 돌아간 만큼(1~2). 0이면 스윙 그림을 쓴다 */
  take: number;
  /** 앞 공의 마무리 자세에서 넘어온 만큼(0~1). 1이면 다 넘어왔다 */
  reset: number;
  /** 다 본 뒤 지난 공 궤적을 밝히는 정도 */
  fan: number;
  /** 이어 보기에서 친 공이 나는 것을 투구 화면에서 보이는 중인지(맞은 때부터 타구 화면으로 바뀔 때까지) */
  flying: boolean;
};

const clamp = (t: number, low = 0, high = 1) => Math.min(high, Math.max(low, t));
const ease = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 공이 닿은 뒤 화면 시각 → 실제 시각(초). 2.7배 느린 화면이 실제 빠르기로 풀린다. 방망이와 맞은 공이 함께 쓴다 */
const realSeconds = (after: number) => {
  const r = Math.min(after, RELEASE);
  return after / SLOW + (1 - 1 / SLOW) * ((r * r) / (2 * RELEASE) + after - r);
};
/** 맞은 공의 시간표: 끝(야수가 잡은 자리)에 닿는 때(land, 맞은 뒤 화면 시각)와, 화면 시각마다 공이 간 만큼(flown, 0~1) */
export function hitClock(atBat: ReplayAtBat) {
  const seconds = hitSeconds(atBat);
  return {
    seconds,
    land: seconds + (RELEASE * (1 - 1 / SLOW)) / 2,
    flown: (after: number) => (after <= 0 ? 0 : clamp(realSeconds(after) / seconds)),
  };
}
const rgba = (hex: string, alpha: number) =>
  `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;
/** 같은 씨앗이면 같은 수가 나오는 난수(관중석 불빛 자리) */
function seeded(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const images = new Map<string, HTMLImageElement>();
function image(src: string): HTMLImageElement {
  let img = images.get(src);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.src = src;
    images.set(src, img);
  }
  return img;
}
const loaded = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;

const folderOf = (url: string) => url.slice(0, url.lastIndexOf("/"));
let preloading = 0;

/**
 * 그림들을 묶음 차례대로 미리 받는다(한 묶음을 다 받아야 다음 묶음을 요청한다). 한 장 받을 때마다 onEach를 부르고,
 * 모두 끝나면(못 받은 것은 건너뛴다) 끝난다. 모든 그림을 한꺼번에 요청하면 서버가 대역을 고루 나눠 보내, 느린 망에서는
 * 첫 묶음(움직임 전체를 성기게 덮는 그림)까지 다 같이 늦게 끝난다.
 * 전에 못 받은 그림은 여기서만 다시 받는다(망이 잠깐 끊겼던 경우). 타자를 그리는 쪽(batterArt)은 받아 둔 것만 보고 새로
 * 요청하지 않는다. 다른 묶음(유니폼·낮밤) 폴더의 그림은 놓아준다: 한 묶음을 풀어 두면 많게는 약 230MB라, 여러 경기를
 * 이어 볼 때 쌓이지 않게 한다. 새로 부르면 앞서 받던 차례는 지금 묶음까지만 받고 그만둔다.
 * 묶음 하나를 다 받을 때마다 onGroup에 지금까지 받은 묶음 수를 알린다(다 받기 전에 재생을 시작하려는 쪽이 쓴다)
 */
export async function preload(groups: string[][], onEach: () => void, onGroup?: (received: number) => void): Promise<void> {
  const turn = ++preloading;
  const folders = new Set(groups.flat().map(folderOf));
  for (const url of images.keys()) if (!folders.has(folderOf(url))) images.delete(url);
  for (const [n, urls] of groups.entries()) {
    if (turn !== preloading) return;
    await Promise.all(
      urls.map((url) => {
        const before = images.get(url);
        if (before?.complete && before.naturalWidth === 0) images.delete(url);
        const img = image(url);
        return loaded(img) ? undefined : img.decode().then(onEach, () => undefined);
      }),
    );
    onGroup?.(n + 1);
  }
}

const zoneProject =
  (b: Layer): Project =>
  (x, height, depth) => {
    const f = ZONE_CAMERA.focal * b.scale;
    const d = depth + ZONE_CAMERA.back;
    return [b.cx + (x * f) / d, b.hy + ((ZONE_CAMERA.height - height) * f) / d, f / d];
  };

/** 우타자면 좌우로 뒤집어 그린다(구장·타자 그림만. 공과 존은 실제 자리 그대로) */
function mirrored(x: CanvasRenderingContext2D, b: Layer, draw: () => void) {
  x.save();
  if (b.flip) {
    x.translate(b.cx, 0);
    x.scale(-1, 1);
    x.translate(-b.cx, 0);
  }
  draw();
  x.restore();
}

/** 글자 판이 얹히는 위쪽을 어둡게 */
function shade(x: CanvasRenderingContext2D, width: number) {
  const gradient = x.createLinearGradient(0, 0, 0, 84);
  gradient.addColorStop(0, "rgba(6,10,18,.5)");
  gradient.addColorStop(1, "rgba(6,10,18,0)");
  x.fillStyle = gradient;
  x.fillRect(0, 0, width, 84);
}

/** 멀리서 가늘게 와서 가까울수록 굵어지는 반투명 띠 */
function ribbon(x: CanvasRenderingContext2D, points: Point[], from: number, to: number, color: string, alpha: number) {
  const n = points.length;
  for (let j = 1; j < n; j++) {
    const p = points[j - 1];
    const q = points[j];
    const k = j / (n - 1);
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const a = mix(from, to, ((j - 1) / (n - 1)) ** 1.6);
    const b = mix(from, to, k ** 1.6);
    x.fillStyle = rgba(color, alpha * (0.5 + 0.5 * k));
    x.beginPath();
    x.moveTo(p[0] + nx * a, p[1] + ny * a);
    x.lineTo(q[0] + nx * b + (dx / length) * 0.5, q[1] + ny * b + (dy / length) * 0.5);
    x.lineTo(q[0] - nx * b + (dx / length) * 0.5, q[1] - ny * b + (dy / length) * 0.5);
    x.lineTo(p[0] - nx * a, p[1] - ny * a);
    x.fill();
  }
}

function drawBall(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, spin: number) {
  const gradient = x.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  gradient.addColorStop(0, "#fff");
  gradient.addColorStop(1, "#cfd5de");
  x.fillStyle = "rgba(0,0,0,.28)";
  x.beginPath();
  x.arc(cx, cy + r * 0.25, r * 1.12, 0, 7);
  x.fill();
  x.fillStyle = gradient;
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.fill();
  if (r <= 4) return;
  // 가까이 오면 실밥이 보인다
  x.save();
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.clip();
  x.translate(cx, cy);
  x.rotate(spin);
  x.strokeStyle = "#c8323b";
  x.lineWidth = Math.max(0.8, r * 0.13);
  for (const side of [-1, 1]) {
    x.beginPath();
    x.arc(side * r * 1.25, 0, r * 0.92, 0, 7);
    x.stroke();
  }
  x.restore();
}

/** 번호 원: 공이 홈플레이트를 지난 자리 */
function drawMarker(x: CanvasRenderingContext2D, cx: number, cy: number, number: number, kind: PitchKind, r: number) {
  x.fillStyle = "rgba(0,0,0,.3)";
  x.beginPath();
  x.arc(cx, cy + 1.5, r + 1.5, 0, 7);
  x.fill();
  x.fillStyle = "#fff";
  x.beginPath();
  x.arc(cx, cy, r + 1.5, 0, 7);
  x.fill();
  x.fillStyle = KIND_COLOR[kind];
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.fill();
  x.fillStyle = KIND_INK[kind];
  x.font = `700 ${r * 1.2}px ${FONT}`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(String(number), cx, cy + r * 0.07);
}

/** 캔버스를 못 쓰는 브라우저: 그림 없이 글자 판과 공 목록만 남는다 */
const NO_STAGE: Stage = { play() {}, show() {}, resize() {}, redraw() {}, pause() {}, resume() {}, destroy() {} };

export function createStage(o: Options): Stage {
  const { atBat } = o;
  const pitches = atBat.pitches;
  const lastIndex = pitches.length - 1;
  const zoneCtx = o.zone.getContext("2d");
  const fieldCtx = o.field.getContext("2d");
  /** 타자 그림 여러 장을 비율대로 더해 둘 화면 밖 캔버스 */
  const blend = document.createElement("canvas");
  const blendCtx = blend.getContext("2d");
  if (!zoneCtx || !fieldCtx || !blendCtx) {
    o.onChange({ pitch: lastIndex, arrived: true, chain: false, call: false, stopped: true, view: "zone" });
    return NO_STAGE;
  }

  const paths = pitches.map((pitch) => (pitch.flight ? pitchPath(pitch.flight) : null));
  /** 공마다 홈플레이트를 지난 자리 */
  const ends: (Vec3 | null)[] = paths.map((path) => (path ? path(1) : null));
  const hit = hitPath(atBat);
  const { seconds: hitTime, land, flown } = hitClock(atBat);
  const anyFlight = pitches.find((pitch) => pitch.flight)?.flight ?? null;
  const lastKind: PitchKind | null = lastIndex >= 0 ? pitches[lastIndex].kind : null;
  /** 타구 길의 색: 타자의 홈런은 금색, 그 밖은 출루 파랑 · 아웃 빨강 */
  const hitColor = o.celebrate ? "#ffd23f" : lastKind === "reach" ? "#6db3ff" : "#ff8377";
  const distance = hit ? carryOf(atBat.play) : null;
  const runners = atBat.track ? [atBat.track.onFirst, atBat.track.onSecond, atBat.track.onThird] : [false, false, false];
  let park = hit && createPark(o.park);
  const clock = () => performance.now() / 1000;

  let ratio = 1;
  let zone: Layer = { width: 0, scale: ZONE_SCALE, cx: 0, hy: 0, flip: false };
  /** 맞은 뒤 시각 → 타구 화면 카메라. 무대 폭에 맞춰 만든다 */
  let camera: ((after: number) => LiveCamera) | null = null;
  let i = lastIndex < 0 ? -1 : 0;
  let chain = false;
  let t0 = 0;
  /** 판정을 알린 공 */
  let said = -1;
  let rest: StageView = "zone";
  let raf = 0;
  /** 다 보여 주지 않은 움직임이 남았는지 */
  let running = false;
  let pausedAt: number | null = null;
  let state: StageState = { ...INITIAL_STAGE, pitch: i };
  let lastScene: Scene = { i, now: 0, u: 0, after: -1, swing: STANCE, take: 0, reset: 1, fan: 0, flying: false };
  let lastFieldOpacity = 0;
  /** 화면에서 지워진 뒤(늦게 온 그림·크기 알림이 와도 그리지 않는다) */
  let dead = false;

  const emit = (patch: Partial<StageState>) => {
    const next = { ...state, ...patch };
    if (
      next.pitch === state.pitch &&
      next.arrived === state.arrived &&
      next.chain === state.chain &&
      next.call === state.call &&
      next.stopped === state.stopped &&
      next.view === state.view
    )
      return;
    state = next;
    o.onChange(next);
  };

  function layout() {
    const width = o.zone.clientWidth;
    ratio = Math.min(3, window.devicePixelRatio || 1);
    for (const canvas of [o.zone, o.field, o.park]) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(STAGE_HEIGHT * ratio);
    }
    blend.width = Math.round((BATTER_BOX[2] - BATTER_BOX[0]) * ZONE_SCALE * ratio);
    blend.height = Math.round((BATTER_BOX[3] - BATTER_BOX[1]) * ZONE_SCALE * ratio);
    // 좌타자는 홈플레이트 오른쪽(1루 쪽)에 선다. 타자 자리만큼 존을 반대쪽으로 민다
    const left = o.bats === "L";
    zone = { width, scale: ZONE_SCALE, cx: width / 2 + (left ? -40 : 40), hy: ZONE_ART.y * ZONE_SCALE, flip: !left };
    camera = hit && liveTrack(hit, flown, land, width);
  }

  /** 번호 원이 무대 밖으로 나가지 않게 */
  const keep = (q: Point): [number, number] => [clamp(q[0], 14, zone.width - 14), clamp(q[1], 14, STAGE_HEIGHT - 14)];

  function drawStrikeZone(x: CanvasRenderingContext2D, project: Project, index: number) {
    const flight = (index >= 0 ? pitches[index].flight : null) ?? anyFlight;
    const top = flight?.zoneTop ?? DEFAULT_ZONE.top;
    const bottom = flight?.zoneBottom ?? DEFAULT_ZONE.bottom;
    const a = project(-ZONE_HALF_WIDTH, top, PLATE_FRONT);
    const b = project(ZONE_HALF_WIDTH, bottom, PLATE_FRONT);
    const w = b[0] - a[0];
    const h = b[1] - a[1];
    x.fillStyle = "rgba(255,255,255,.09)";
    x.fillRect(a[0], a[1], w, h);
    x.strokeStyle = "rgba(255,255,255,.5)";
    x.lineWidth = 1;
    x.beginPath();
    for (const j of [1, 2]) {
      x.moveTo(a[0] + (w * j) / 3, a[1]);
      x.lineTo(a[0] + (w * j) / 3, b[1]);
      x.moveTo(a[0], a[1] + (h * j) / 3);
      x.lineTo(b[0], a[1] + (h * j) / 3);
    }
    x.stroke();
    x.strokeStyle = "rgba(255,255,255,.95)";
    x.lineWidth = 1.5;
    x.strokeRect(a[0], a[1], w, h);
  }

  /**
   * 장면의 타자 그림들과 섞는 비율. 스윙 시각의 앞뒤 두 장을 겹쳐 이어서 장면 사이가 끊겨 보이지 않는다
   */
  function batterArt(s: Scene): [HTMLImageElement, number][] {
    const got = (art: BatterArt, frame: number) => {
      const img = images.get(batterUrl(o.uniform, o.light, art, frame));
      return img && loaded(img) ? img : null;
    };
    // 아직 못 받은 장면은 받은 것 가운데 가장 가까운 장면으로 대신한다(고르는 규칙은 batterPick). 하나도 없으면 null
    const at = (art: BatterArt, frame: number): HTMLImageElement | null => {
      const pick = batterPick(art, frame, (kind, near) => got(kind, near) !== null);
      return pick && got(...pick);
    };
    const swingArt = (j: number): BatterArt => (j >= 0 && batterArtOf(pitches[j], o.bats) === "high" ? "high" : "low");
    let art: [HTMLImageElement | null, number][];
    if (s.take > 0) {
      // 지켜보는 그림: 디딘 장면(스윙 그림) → 지켜보는 그림들 → 준비 자세(스윙 그림 0번)
      let k = 0;
      while (k < TAKE_STEPS.length && s.take >= TAKE_STEPS[k]) k++;
      const from = k === 0 ? 0 : TAKE_STEPS[k - 1];
      const a = clamp((s.take - from) / ((k === TAKE_STEPS.length ? 2 : TAKE_STEPS[k]) - from));
      art = [
        [k === 0 ? at("low", TAKE_FRAME) : at("take", k - 1), 1 - a],
        [k === TAKE_STEPS.length ? at("low", 0) : at("take", k), a],
      ];
    } else {
      let k = 0;
      while (k < SWING_TIMES.length - 2 && s.swing >= SWING_TIMES[k + 1]) k++;
      const a = clamp((s.swing - SWING_TIMES[k]) / (SWING_TIMES[k + 1] - SWING_TIMES[k]));
      art = [
        [at(swingArt(s.i), k), 1 - a],
        [at(swingArt(s.i), k + 1), a],
      ];
    }
    if (s.reset < 1)
      art = [[at(swingArt(s.i - 1), SWING_TIMES.length - 1), 1 - s.reset], ...art.map(([img, weight]): [HTMLImageElement | null, number] => [img, weight * s.reset])];
    return art.filter((entry): entry is [HTMLImageElement, number] => entry[0] !== null && entry[1] > 0.004);
  }

  function drawZone(s: Scene) {
    const x = zoneCtx!;
    const b = zone;
    const project = zoneProject(b);
    x.setTransform(ratio, 0, 0, ratio, 0, 0);
    x.clearRect(0, 0, b.width, STAGE_HEIGHT);
    mirrored(x, b, () => {
      // 그릴 때마다 찾는다. 만들 때 잡아 두면, 못 받았던 배경을 preload가 다시 받아도 옛 그림만 보게 된다
      const zoneBg = image(parkUrl("zone", o.light));
      if (loaded(zoneBg))
        x.drawImage(zoneBg, b.cx - ZONE_ART.x * b.scale, b.hy - ZONE_ART.y * b.scale, ZONE_ART.width * b.scale, ZONE_ART.height * b.scale);
    });
    shade(x, b.width);
    // 맞은 공이 나는 동안은 존과 공 자리를 걷어낸다
    const marks = s.flying ? clamp(1 - s.after / CLEAR) : 1;
    x.globalAlpha = marks;
    if (marks > 0) drawStrikeZone(x, project, s.i);

    const trail = (j: number, alpha: number, until: number, color: string, width = 9) => {
      const path = paths[j];
      if (!path) return;
      const points: Point[] = [];
      for (let n = 0; n <= 30; n++) points.push(project(...path((n / 30) * until)));
      ribbon(x, points, 0.8, width, color, alpha);
    };
    for (let j = 0; j < s.i; j++) trail(j, mix(0.3, 0.44, s.fan), 1, TRAIL_COLOR[pitches[j].kind]);
    const path = s.i >= 0 ? paths[s.i] : null;
    const end = s.i >= 0 ? ends[s.i] : null;
    if (path && s.u > 0) {
      if (s.after < 0) {
        // 날아오는 동안은 흰 띠와 공, 닿은 뒤에는 판정 색 띠
        trail(s.i, 0.5, s.u, "#ffffff", 6);
        const q = project(...path(s.u));
        drawBall(x, q[0], q[1], Math.max(2.2, 0.15 * q[2]), s.u * 24);
      } else {
        trail(s.i, mix(0.7, 0.46, clamp(s.after / 0.7)), 1, TRAIL_COLOR[pitches[s.i].kind]);
      }
    }

    x.globalAlpha = 1;
    if (s.flying) {
      // 홈 뒤로 뜬 공은 이 카메라 뒤로 넘어가므로 앞에 있을 때까지만 그린다
      let until = flown(s.after);
      while (until > 0 && hit!.at(until)[2] < 4 - ZONE_CAMERA.back) until -= 0.01;
      drawFlight(x, project, ZONE_LIFT, until, s.now, { glow: 12, line: 4, ball: 3.4, tail: 0.15, shadow: 0.4 });
    }

    const art = batterArt(s);
    mirrored(x, b, () => {
      // 그림 상자를 화면 픽셀에 맞춘다(섞은 그림을 옮길 때 한 번 더 흐려지지 않게)
      const left = Math.round((b.cx + BATTER_BOX[0] * b.scale) * ratio) / ratio;
      const top = Math.round((b.hy + BATTER_BOX[1] * b.scale) * ratio) / ratio;
      const width = blend.width / ratio;
      const height = blend.height / ratio;
      if (art.length === 1) x.drawImage(art[0][0], left, top, width, height);
      else if (art.length > 1) {
        // 화면 밖에서 비율대로 더한 뒤 올린다. 무대에 바로 겹쳐 그리면 사라지는 쪽 그림이 끝까지 진하게 남는다
        const total = art.reduce((sum, [, weight]) => sum + weight, 0);
        blendCtx!.clearRect(0, 0, blend.width, blend.height);
        blendCtx!.globalCompositeOperation = "lighter";
        for (const [img, weight] of art) {
          blendCtx!.globalAlpha = weight / total;
          blendCtx!.drawImage(img, 0, 0, blend.width, blend.height);
        }
        x.drawImage(blend, left, top, width, height);
      }
    });

    for (let j = 0; j < s.i && marks > 0; j++) {
      const at = ends[j];
      if (!at) continue;
      x.globalAlpha = marks;
      const q = keep(project(...at));
      drawMarker(x, q[0], q[1], j + 1, pitches[j].kind, 10.5);
    }
    x.globalAlpha = 1;
    if (end && s.after >= 0) {
      const pitch = pitches[s.i];
      const q = keep(project(...end));
      if (pitch.swing === "hit" && s.after < 0.16 && !o.calm) {
        // 맞는 순간 빛
        const glow = x.createRadialGradient(q[0], q[1], 0, q[0], q[1], 70);
        glow.addColorStop(0, `rgba(255,255,255,${0.85 * (1 - s.after / 0.16)})`);
        glow.addColorStop(1, "rgba(255,255,255,0)");
        x.fillStyle = glow;
        x.fillRect(q[0] - 70, q[1] - 70, 140, 140);
      }
      if (s.after < 0.5 && !o.calm) {
        const z = ease(s.after / 0.5);
        x.strokeStyle = rgba(pitch.swing === "hit" ? "#ffffff" : TRAIL_COLOR[pitch.kind], 0.9 * (1 - z));
        x.lineWidth = 2;
        x.beginPath();
        x.arc(q[0], q[1], mix(12, 34, z), 0, 7);
        x.stroke();
      }
      // 번호 원 크기(11.5px, 닿는 순간 1.45배)를 바꾸면 헛스윙 그림을 고르는 거리(src/lib/atbat.ts의 TOUCH_FEET)도 맞춘다
      if (!s.flying) drawMarker(x, q[0], q[1], s.i + 1, pitch.kind, 11.5 * (s.after < 0.18 && !o.calm ? 1 + 0.45 * (1 - ease(s.after / 0.18)) : 1));
    }
  }

  /** 타구가 지나온 길: 땅에 진 그림자(점선), 타구 선, 공. 공의 자리를 돌려준다 */
  function drawFlight(
    x: CanvasRenderingContext2D,
    project: Project,
    lift: number,
    u: number,
    now: number,
    look: { glow: number; line: number; ball: number; tail: number; shadow: number },
  ): Point | null {
    if (!hit || u <= 0) return null;
    const points: Point[] = [];
    const ground: Point[] = [];
    for (let n = 0; n <= 70; n++) {
      // 카메라에 가까운 쪽(맞은 자리)을 더 촘촘하게 이어 꺾여 보이지 않게 한다
      const q = drawnAt(hit, (n / 70) ** 1.35 * u, lift);
      points.push(project(...q));
      ground.push(project(q[0], 0, q[2]));
    }
    const trace = (line: Point[]) => {
      x.beginPath();
      line.forEach((q, j) => (j ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])));
    };
    x.lineCap = "round";
    x.lineJoin = "round";
    x.strokeStyle = `rgba(0,0,0,${0.32 * look.shadow})`;
    x.lineWidth = 2.4;
    x.setLineDash([2, 5]);
    trace(ground);
    x.stroke();
    x.setLineDash([]);
    x.strokeStyle = rgba(hitColor, 0.28);
    x.lineWidth = look.glow;
    trace(points);
    x.stroke();
    const head = points[points.length - 1];
    const gradient = x.createLinearGradient(points[0][0], points[0][1], head[0], head[1]);
    gradient.addColorStop(0, `rgba(255,255,255,${look.tail})`);
    gradient.addColorStop(1, hitColor);
    x.strokeStyle = gradient;
    x.lineWidth = look.line;
    trace(points);
    x.stroke();
    if (u < 1) drawBall(x, head[0], head[1], clamp(0.16 * head[2], look.ball, 13), now * 20);
    return head;
  }

  /** 받아 둔 구장 파노라마. 새로 요청하지 않는다(받는 차례는 preload가 정한다) */
  function panoramas(): [PanoramaView, HTMLImageElement][] {
    return (["wide", "far"] as const).flatMap((view) => {
      const img = images.get(parkUrl(view, o.light));
      return img && loaded(img) ? [[view, img] as [PanoramaView, HTMLImageElement]] : [];
    });
  }
  const loadPark = () => {
    if (hit) for (const [view, img] of panoramas()) park?.load(view, img);
  };

  function drawField(s: Scene) {
    if (!hit || !camera) return;
    const x = fieldCtx!;
    const width = zone.width;
    const c = camera(s.after);
    const project = liveProject(c, width);
    x.setTransform(ratio, 0, 0, ratio, 0, 0);
    x.clearRect(0, 0, width, STAGE_HEIGHT);
    loadPark();
    if (!park?.draw(c, ratio)) drawStrips(x, panoramas(), c, ratio);
    shade(x, width);
    // 타석을 시작할 때 주자(1·2·3루)
    const bases: [number, number][] = [
      [63.6, 63.6],
      [0, 127.3],
      [-63.6, 63.6],
    ];
    bases.forEach(([side, depth], j) => {
      if (!runners[j]) return;
      const q = project(side, 0, depth);
      x.fillStyle = "rgba(0,0,0,.35)";
      x.beginPath();
      x.arc(q[0], q[1] - 3, 8, 0, 7);
      x.fill();
      x.fillStyle = "#fff";
      x.beginPath();
      x.arc(q[0], q[1] - 4, 6.5, 0, 7);
      x.fill();
      x.fillStyle = "#f5b301";
      x.beginPath();
      x.arc(q[0], q[1] - 4, 4.6, 0, 7);
      x.fill();
    });

    const u = flown(s.after);
    const head = drawFlight(x, project, LIVE_LIFT, u, s.now, { glow: 10, line: 3.4, ball: 4.7, tail: 0.4, shadow: 0.8 });
    if (!head) return;

    // 고리와 비거리는 공이 처음 땅에 닿은(또는 뜬 채 잡힌) 자리에 붙인다. 떨어진 뒤 굴러간 타구는 그 자리가 끝점(야수가 잡은 자리)보다 앞이고,
    // 땅볼과 떨어진 자리에서 잡힌 타구는 끝점이 그 자리다
    const landing = hit.landing;
    const rolledOn = landing != null && landing.u < 1;
    const markAt = rolledOn ? landing.u : 1;
    const mark = project(...drawnAt(hit, markAt, LIVE_LIFT));
    /** 그 자리에 닿은 뒤 지난 시간(초). 아직이면 음수 */
    const since = u < markAt ? -1 : (u - markAt) * hitTime + Math.max(0, s.after - land);
    const dot = (q: Point, outer: number, inner: number) => {
      x.fillStyle = "#fff";
      x.beginPath();
      x.arc(q[0], q[1], outer, 0, 7);
      x.fill();
      x.fillStyle = hitColor;
      x.beginPath();
      x.arc(q[0], q[1], inner, 0, 7);
      x.fill();
    };
    if (u >= 1 && rolledOn) dot(head, 6.5, 4.4);
    if (since >= 0) {
      const z = ease(since / 0.6);
      if (since < 0.6 && !o.calm) {
        x.strokeStyle = rgba(hitColor, 1 - z);
        x.lineWidth = 2;
        x.beginPath();
        x.arc(mark[0], mark[1], mix(8, o.celebrate ? 46 : 30, z), 0, 7);
        x.stroke();
      }
      if (rolledOn) dot(mark, 4.8, 3.1);
      else dot(mark, 6.5, 4.4);
      if (distance) {
        x.globalAlpha = clamp(since / 0.25);
        const text = `${distance}m`;
        x.font = `700 14px ${FONT}`;
        const w = x.measureText(text).width + 16;
        // 굴러간 타구는 길이 떨어진 자리를 지나 이어지므로 이름표를 옆(타구가 간 쪽 바깥)에 두고, 끝점이면 위에 둔다
        const side = hit.at(1)[0] >= 0 ? 1 : -1;
        const cx = clamp(rolledOn ? mark[0] + side * (w / 2 + 12) : mark[0], w / 2 + 6, width - w / 2 - 6);
        const cy = rolledOn ? mark[1] : mark[1] + (mark[1] < 70 ? 24 : -22);
        x.fillStyle = "rgba(10,14,22,.82)";
        x.beginPath();
        x.arc(cx - w / 2 + 12, cy, 12, Math.PI / 2, (Math.PI * 3) / 2);
        x.arc(cx + w / 2 - 12, cy, 12, (Math.PI * 3) / 2, Math.PI / 2);
        x.fill();
        x.fillStyle = "#fff";
        x.textAlign = "center";
        x.textBaseline = "middle";
        x.fillText(text, cx, cy + 1);
        x.globalAlpha = 1;
      }
    }
    // 타자의 홈런이면 관중석에서 카메라 불빛이 터진다
    if (o.celebrate && u > 0.7 && !o.calm) {
      const random = seeded(Math.floor(s.now * 11) * 7 + 3);
      for (let j = 0; j < 12; j++) {
        const angle = (random() - 0.5) * 1.5;
        const far = fenceAt(angle) + 20 + random() * 70;
        const q = project(Math.sin(angle) * far, 14 + random() * 34, Math.cos(angle) * far);
        const w = 1 + random() * 1.6;
        x.fillStyle = "rgba(255,255,255,.95)";
        x.beginPath();
        x.arc(q[0], q[1], w, 0, 7);
        x.fill();
        x.fillStyle = "rgba(255,255,255,.22)";
        x.beginPath();
        x.arc(q[0], q[1], w * 3.2, 0, 7);
        x.fill();
      }
    }
  }

  function paint(scene: Scene, fieldOpacity: number) {
    lastScene = scene;
    lastFieldOpacity = fieldOpacity;
    // 타구 화면이 다 덮은 동안은 아래 투구 화면을 그리지 않는다
    if (fieldOpacity < 1) drawZone(scene);
    if (fieldOpacity > 0) drawField(scene);
    o.fieldLayer.style.opacity = String(fieldOpacity);
  }

  function frame() {
    raf = 0;
    const now = clock();
    const t = now - t0;
    const pitch = pitches[i];
    const last = i === lastIndex;
    // 던지기 전 뜸. 이어 보는 둘째 공부터는 짧게
    const wind = i > 0 && chain ? 0.55 : 0.8;
    const travel = pitch.flight ? pitch.flight.plateTime * SLOW : NO_FLIGHT_SECONDS;
    const progress = clamp((t - wind) / travel);
    const after = t - wind - travel;
    if (after >= 0 && said !== i) {
      said = i;
      emit({ arrived: true });
    }
    // 끝으로 갈수록 빨라지게(가까이 올수록 빨라 보인다)
    const u = t < wind ? 0 : progress * (1.34 - 0.34 * progress);
    // 이어 보기의 마지막 공이 인플레이면 타구 화면으로 넘어갔다가 finish에 투구 화면으로 돌아온다
    const batted = last && chain && hit !== null;
    const finish = batted ? land + AFTERMATH : 0.9;
    // 스윙 시각(실제 초). 공이 나는 동안은 공과 같은 느린 화면으로 돌아, 공이 닿을 때 방망이도 닿는다(0)
    const lead = Math.min(travel / SLOW, -STANCE - 0.1);
    let swing: number;
    if (t < wind) {
      // 던지기 전: 준비 자세에서 발을 든다. 끝 빠르기를 느린 화면에 맞춰 공이 뜰 때 움직임이 이어지게 한다
      const p = t / wind;
      const m = wind / SLOW / (-lead - STANCE);
      swing = mix(STANCE, -lead, (3 - m) * p * p + (m - 2) * p * p * p);
    } else if (after < 0) {
      swing = after / SLOW;
    } else {
      // 닿은 뒤: 느린 화면이 실제 빠르기로 풀리며 끝까지 돌린다
      swing = Math.min(FINISH, realSeconds(after));
    }
    let take = 0;
    if (!pitch.swing && swing > TAKE_AT) {
      // 안 치는 공: 앞발을 디딘 데서 멈춰 공을 눈으로 따라가고(0 → 1), 공이 지나가면 일어서며 앞발을 끌어와 준비 자세로 돌아간다(1 → 2)
      take = after < 0 ? 1 - (swing / TAKE_AT) ** 2 : 1 + ease((after - 0.3) / 0.6);
      swing = TAKE_AT;
    }
    const scene: Scene = {
      i,
      now,
      u,
      after,
      swing,
      take,
      // 이어 보다가 앞 공에 방망이를 냈으면 그 마무리 자세에서 겹쳐 넘어온다
      reset: i > 0 && chain && pitches[i - 1].swing ? clamp(t / RESET) : 1,
      fan: last && chain && after > finish ? ease((after - finish) / 0.9) : last && !chain && after > 30 ? 1 : 0,
      flying: batted && after >= 0 && after < HOLD,
    };
    // 중계처럼 한 번에 바뀌고(겹치지 않는다), 다 보고 나면 투구 화면으로 겹쳐 돌아간다
    let fieldOpacity = batted && after >= HOLD ? ease((finish - after) / 0.35) : 0;
    if (rest === "field" && batted && after > finish) fieldOpacity = 1;
    paint(scene, fieldOpacity);

    if (said === i && last) {
      // 타석 결과 글자: 닿자마자 잠깐. 친 공은 타구가 끝까지 갔을 때(잡히거나 담장을 넘을 때. 먼저 뜨면 공을 끝까지 볼 까닭이 없다)
      const show = batted ? after > land - 0.15 && after < finish : after > 0.05 && after < 1.7;
      emit({ call: show || (!chain && after < 1.7) });
    }
    if (!last && chain && after > 0.95) {
      i += 1;
      t0 = now;
      said = -1;
      emit({ pitch: i, arrived: false, call: false });
      // 공 하나만 다시 볼 때 마지막 공이면 결과 글자가 꺼진 뒤(1.7초)에 멈춘다. 먼저 멈추면 글자가 켜진 채 남는다
    } else if (after > (chain && last ? finish + 1.1 : last ? 1.8 : 1.3)) {
      running = false;
      emit({ stopped: true });
      return;
    }
    if (pausedAt === null) raf = requestAnimationFrame(frame);
  }

  const wake = () => {
    if (!raf && pausedAt === null) raf = requestAnimationFrame(frame);
  };
  const halt = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  /** 멈춘 화면은 다시 그릴 계기가 없어서 직접 한 번 그린다(움직이는 중이면 다음 장면이 그린다) */
  const repaint = () => {
    if (!raf) paint(lastScene, lastFieldOpacity);
  };
  const unwatchPark = watchPark(o.park, repaint, () => {
    park = hit && createPark(o.park);
    loadPark();
    repaint();
  });

  layout();
  paint(lastScene, 0);

  return {
    play(k, c) {
      halt();
      // 타구 화면 그림은 첫 공을 던지기 전에 올려 둔다(늦게 받은 것은 redraw에서)
      loadPark();
      rest = "zone";
      if (pausedAt !== null) pausedAt = clock();
      if (lastIndex < 0) {
        // 공이 없는 타석(고의4구 등): 타자가 선 장면과 결과만
        paint({ i: -1, now: 0, u: 0, after: -1, swing: STANCE, take: 0, reset: 1, fan: 0, flying: false }, 0);
        emit({ pitch: -1, arrived: true, chain: false, call: true, stopped: true, view: "zone" });
        return;
      }
      i = clamp(k, 0, lastIndex);
      chain = c;
      said = -1;
      t0 = clock();
      if (o.calm) {
        // 움직임 없이 결과 장면으로
        if (c) i = lastIndex;
        chain = false;
        said = i;
        t0 -= 60;
      }
      running = true;
      emit({ pitch: i, arrived: o.calm, chain, call: false, stopped: false, view: "zone" });
      wake();
    },
    show(view) {
      if (lastIndex < 0) return;
      halt();
      rest = view;
      i = lastIndex;
      chain = true;
      said = lastIndex;
      t0 = clock() - 90;
      if (pausedAt !== null) pausedAt = clock();
      running = true;
      emit({ pitch: i, arrived: true, chain: true, call: false, view });
      wake();
    },
    resize() {
      if (dead || o.zone.clientWidth === zone.width) return;
      layout();
      repaint();
    },
    redraw() {
      if (dead) return;
      loadPark();
      repaint();
    },
    pause() {
      if (pausedAt !== null) return;
      pausedAt = clock();
      halt();
    },
    resume() {
      if (pausedAt === null) return;
      t0 += clock() - pausedAt;
      pausedAt = null;
      if (running) wake();
    },
    destroy() {
      dead = true;
      halt();
      unwatchPark();
      park?.destroy();
      pausedAt = clock();
    },
  };
}
