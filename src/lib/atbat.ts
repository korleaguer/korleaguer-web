// 타석 다시 보기(components/player/AtBatReplay)의 화면 없는 계산: 서버 공 기록을 화면용으로 바꾸고,
// 공이 날아간 자리와 타구 길을 구한다. 좌표는 MLB 값 그대로 피트·초다(x 포수가 볼 때 오른쪽, 높이, 투수 쪽 거리).
// 공과 타구의 위치·구속은 실제 기록이고, 구장·타자 그림은 미리 만든 연출이다(scripts/atbat/render.mjs).
import type { GameLine, GamePlay, PitchFlight, PlayTrack, TrackPitch } from "./api";

/** [옆, 높이, 투수 쪽 거리] 피트 */
export type Vec3 = [number, number, number];

/** 번호 원 색: 볼 초록, 스트라이크·파울 노랑, 타석을 끝낸 공은 출루면 파랑·아웃이면 빨강 */
export type PitchKind = "ball" | "strike" | "reach" | "out";

export type ReplayPitch = {
  /** 판정 글자: '볼', '헛스윙', '타격' … */
  label: string;
  pitchKo: string | null;
  kmh: number | null;
  kind: PitchKind;
  /** 이 공 뒤 볼카운트 "1-2". 타석을 끝낸 공은 null */
  count: string | null;
  balls: number;
  strikes: number;
  /** 방망이를 냈는지: 헛스윙(miss), 맞힘(hit, 파울 포함), 안 냄(null) */
  swing: "miss" | "hit" | null;
  flight: PitchFlight | null;
};

export type ReplayAtBat = {
  play: GamePlay;
  track: PlayTrack | null;
  pitches: ReplayPitch[];
  /** 안타·볼넷·몸에 맞는 공 */
  reached: boolean;
  homeRun: boolean;
  /** 친 공이 간 곳을 알아 타구 화면을 보일 수 있는지 */
  hasHitPath: boolean;
};

const HITS = new Set(["single", "double", "triple", "home_run"]);
const WALKS = new Set(["walk", "intent_walk", "hit_by_pitch"]);
const STRIKEOUTS = new Set(["strikeout", "strikeout_double_play", "strikeout_triple_play"]);

/** 손을 떠날 때 홈플레이트까지 거리: 투수판(60.5피트)에서 내디딘 만큼 뺀다. 내디딘 거리를 모르면 평균 6피트 */
const RELEASE_FROM = 60.5;
const DEFAULT_EXTENSION = 6;
/** 홈플레이트 앞 끝(17인치) */
const PLATE_FRONT = 17 / 12;

/** 손을 떠나는 때와 홈플레이트 앞 끝에 닿는 때(초). 앞으로 간 거리 y(t) = y0 + vy0·t + ay·t²/2 를 t로 푼다 */
function flightTimes(f: PitchFlight): [number, number] {
  const timeAt = (y: number) =>
    // 가속도가 0에 가까우면 나눌 수 없어 같은 빠르기로 온다고 본다
    Math.abs(f.ay) < 1e-6 ? (y - f.y0) / f.vy0 : (-f.vy0 - Math.sqrt(Math.max(0, f.vy0 ** 2 - 2 * f.ay * (f.y0 - y)))) / f.ay;
  return [timeAt(RELEASE_FROM - (f.extension ?? DEFAULT_EXTENSION)), timeAt(PLATE_FRONT)];
}

/**
 * 그릴 수 있는 궤적만 남긴다. 값이 이상해(공이 홈 쪽으로 가지 않음, 숫자가 아님) 시간을 풀 수 없으면 궤적 없는 공으로 다룬다.
 * 그러지 않으면 자리가 NaN이 되어 그리다가 멈추고, 그 타석의 공 목록이 가려진 채 남는다
 */
function usableFlight(f: PitchFlight | null): PitchFlight | null {
  if (!f) return null;
  const values = [f.x0, f.y0, f.z0, f.vx0, f.vy0, f.vz0, f.ax, f.ay, f.az, f.plateTime, f.zoneTop, f.zoneBottom];
  if (!values.every(Number.isFinite) || f.vy0 >= 0 || f.plateTime <= 0) return null;
  const [start, end] = flightTimes(f);
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? f : null;
}

function toPitch(pitch: TrackPitch, last: boolean, ended: boolean, reached: boolean, out: boolean): ReplayPitch {
  const final = last && ended;
  return {
    label: pitch.callKo,
    pitchKo: pitch.pitchKo,
    kmh: pitch.pitchKmh,
    // 실책·야수선택처럼 아웃 없이 살아 나간 타구도 파랑이다
    kind: final ? (reached || !out ? "reach" : "out") : pitch.call === "BALL" ? "ball" : "strike",
    count: final ? null : `${pitch.balls}-${pitch.strikes}`,
    balls: pitch.balls,
    strikes: pitch.strikes,
    swing: pitch.call === "SWINGING_STRIKE" ? "miss" : pitch.call === "IN_PLAY" || pitch.call === "FOUL" ? "hit" : null,
    flight: usableFlight(pitch.flight),
  };
}

/**
 * 경기의 타석들을 다시 보기용으로 바꾼다. 궤적이 있는 공이 하나도 없으면(옛 경기, 추적 장비 없는 마이너 구장) null이고,
 * 그때 창은 글자 타석 목록을 그대로 보인다
 */
export function replayAtBats(plays: GamePlay[]): ReplayAtBat[] | null {
  if (!plays.some((play) => play.track?.pitches.some((pitch) => usableFlight(pitch.flight)))) return null;
  return plays.map((play) => {
    const track = play.track ?? null;
    const lastCall = track?.pitches.at(-1)?.call;
    // 타석이 끝났는지(이닝이 주루사로 끝나 타석이 중간에 끊기면 false)
    const ended =
      lastCall === "IN_PLAY" || lastCall === "HIT_BY_PITCH" || WALKS.has(play.eventType) || STRIKEOUTS.has(play.eventType);
    const reached = HITS.has(play.eventType) || WALKS.has(play.eventType);
    const out = track != null && track.outsAfter > track.outsBefore;
    const count = track?.pitches.length ?? 0;
    return {
      play,
      track,
      pitches: track?.pitches.map((pitch, i) => toPitch(pitch, i === count - 1, ended, reached, out)) ?? [],
      reached,
      homeRun: play.eventType === "home_run",
      hasHitPath: lastCall === "IN_PLAY" && track?.hitSpot != null,
    };
  });
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const paths = new WeakMap<PitchFlight, (u: number) => Vec3>();

/** 공이 손을 떠나(u = 0) 홈플레이트 앞 끝에 닿을 때(u = 1)까지의 자리. 처음 위치·속도·가속도로 계산한다 */
export function pitchPath(f: PitchFlight): (u: number) => Vec3 {
  const known = paths.get(f);
  if (known) return known;
  const [start, end] = flightTimes(f);
  const path = (u: number): Vec3 => {
    const t = mix(start, end, u);
    return [f.x0 + f.vx0 * t + (f.ax * t * t) / 2, f.z0 + f.vz0 * t + (f.az * t * t) / 2, f.y0 + f.vy0 * t + (f.ay * t * t) / 2];
  };
  paths.set(f, path);
  return path;
}

/** 홈에서 그 방향(라디안, 중견수 쪽 0) 담장까지 거리(피트). 구장마다 다르지만 가운데 398·양 끝 330인 보통 구장으로 둔다 */
export function fenceAt(angle: number): number {
  const deg = Math.abs(angle) * 57.3;
  return deg < 45 ? 398 - 68 * (deg / 45) ** 2 : Math.max(75, 330 - (deg - 45) * 4.6);
}

/** 발사각을 모르는 타구는 낮은 직선타로 그린다 */
const DEFAULT_LAUNCH_DEG = 12;
const FEET_PER_METER = 3.281;
/** 처음 땅에 닿은 자리가 이보다 가까우면(피트) 땅볼로 그린다. 더 멀리 떠서 간 공은 발사각이 낮아도 직선타다 */
const GROUNDER_WITHIN = 40;
/** 홈런이 아닌 타구를 그림 속 담장 앞에 두는 여유(피트) */
const FENCE_MARGIN = 6;
/**
 * 안타가 아닌데 발사각이 이보다 높으면(도) 뜬 채 잡힌 타구로 본다. 잡은 자리는 구장 그림 좌표에서 어림한 값이라
 * 뜬공도 비거리보다 8~34% 길게 찍힐 때가 있다. 서버 기록 768타석에서 그렇게 어긋난 뜬공은 모두 52도 이상,
 * 떨어진 뒤 굴러가 잡힌 땅볼은 모두 24도 이하였다(2026-12-24)
 */
const CAUGHT_ABOVE_DEG = 25;
/**
 * 홈 뒤쪽 타구(포수 뒤 파울 뜬공)를 두는 가장 먼 자리(피트). 더 뒤에서 잡힌 공은 방향만 살려 이 안으로 당겨 그린다.
 * 투구 화면 카메라가 홈 뒤 16피트, 타구 화면 카메라(atbatCamera.ts)가 112피트라, 카메라에 너무 가까워지지 않게 한다
 */
const BEHIND_HOME = 18;
/** 뜬공 그림이 땅에서 올라가는 가장 큰 높이(피트). 이보다 높으면 타구 화면(atbatCamera.ts)이 길 전체를 담으려고 너무 멀리 물러나
 * 구장이 작아진다. 서버 기록 769타석에서 가장 높이 그려진 공은 147피트라, 그 기록에서 이 상한에 걸리는 타구는 없다 */
const PEAK_MAX = 180;

/**
 * 날아간 거리로 보일 비거리(m). 땅볼의 비거리는 홈 앞에서 처음 땅에 닿은 곳까지라 '2m' 같은 값이고,
 * 외야까지 굴러간 안타 옆에 두면 틀린 숫자로 읽힌다. 그런 값은 보이지 않는다(null)
 */
export function carryOf(play: GamePlay): number | null {
  const meters = play.distanceM;
  if (meters == null) return null;
  return play.eventType === "home_run" || meters * FEET_PER_METER >= GROUNDER_WITHIN ? meters : null;
}

export type HitPath = {
  /** 맞은 자리(u = 0)에서 야수가 잡은 자리(u = 1)까지 */
  at: (u: number) => Vec3;
  /** 뜬 타구가 처음 땅에 닿은(또는 뜬 채 잡힌) 때와 자리. 비거리는 이 자리까지다. 땅볼은 null */
  landing: { u: number; spot: Vec3 } | null;
};

/**
 * 친 공의 길. MLB가 주는 타구 자리(hitSpot)는 공이 떨어진 곳이 아니라 야수가 처음 잡은 곳이고,
 * 비거리(distanceM)는 처음 땅에 닿은(또는 뜬 채 잡힌) 곳까지다. 그래서 뜬 타구는 같은 방향의 비거리 지점에 먼저 떨어뜨리고
 * 거기서 잡은 자리까지 굴린다(둘을 같은 자리로 그리면 40m 날아가 73m에서 잡힌 안타가 73m 날아간 것이 된다).
 * 잡은 자리·비거리·발사각은 기록이고 사이의 곡선은 어림이다. 땅볼은 튀며 굴러가고 홈런은 담장 밖까지 간다.
 * 안타가 아닌 높이 뜬 공은 뜬 채 잡힌 것이라, 잡은 자리가 비거리보다 길게 찍혀도 떨어뜨려 굴리지 않는다.
 * 구장 그림은 보통 구장 하나라, 홈런이 아닌 타구는 실제 담장이 더 깊은 곳에서 잡혔어도 그림 담장 안에 둔다
 */
export function hitPath(atBat: ReplayAtBat): HitPath | null {
  const spot = atBat.track?.hitSpot;
  if (!atBat.hasHitPath || !spot) return null;
  const lastFlight = atBat.pitches.at(-1)?.flight;
  const from: Vec3 = lastFlight ? pitchPath(lastFlight)(1) : [0, 2.5, PLATE_FRONT];
  const direction = Math.atan2(spot.x, spot.y);
  const launch = ((atBat.play.launchAngle ?? DEFAULT_LAUNCH_DEG) * Math.PI) / 180;
  const fielded = Math.hypot(spot.x, spot.y);
  const behind = Math.cos(direction) < 0 ? BEHIND_HOME / -Math.cos(direction) : Infinity;
  const reach = atBat.homeRun
    ? Math.max(fielded, fenceAt(direction) + 16)
    : Math.min(fielded, fenceAt(direction) - FENCE_MARGIN, behind);
  const carried = atBat.play.distanceM != null ? atBat.play.distanceM * FEET_PER_METER : null;
  // 뜬 채 잡힌 공은 어느 갈래에서도 굴리지 않는다. 홈 근처에서 잡힌 뜬공(포수 뜬공, 번트 뜬공)은 비거리가 땅볼만큼 짧다
  const caught = !atBat.reached && (atBat.play.launchAngle ?? 0) >= CAUGHT_ABOVE_DEG;
  // 비거리를 모르는 기록(옛 응답)은 발사각 8도 아래를 땅볼로 본다
  const grounder = !atBat.homeRun && !caught && (carried != null ? carried < GROUNDER_WITHIN : launch <= 0.14);
  /** 처음 땅에 닿은(또는 뜬 채 잡힌) 자리까지 거리 */
  let land = reach;
  if (grounder) land = Math.min(reach, Math.max(6, Math.min(reach * 0.6, carried ?? from[1] / Math.max(0.1, Math.tan(-launch)))));
  // 잡은 자리와 비거리가 거의 같으면(7% 안) 뜬 채 잡혔거나 떨어진 자리에서 잡은 것이다
  else if (!atBat.homeRun && !caught && carried != null && carried < reach * 0.93) land = carried;
  const rolls = land < reach;
  // 아주 높이 뜬 공은 그림의 꼭대기를 PEAK_MAX에서 멈춘다(그 위까지 담으면 타구 화면에서 구장이 너무 작아진다)
  const lift = Math.min(Math.tan(launch) * (launch < 0.7 ? 1.95 : 1.45), (PEAK_MAX * 4) / land);
  // 굴러가는 공은 갈수록 느려지고, 떠서 끝까지 간 공은 거의 같은 빠르기로 간다
  const reachAt = (u: number) => reach * (rolls ? 1 - (1 - u) ** 1.5 : u * (1.12 - 0.12 * u));
  const at = (u: number): Vec3 => {
    const r = reachAt(u);
    let height: number;
    if (rolls && r >= land) {
      const rolled = r - land;
      height = Math.abs(Math.sin((rolled / Math.max(18, reach / 4)) * Math.PI)) * (grounder ? 7 : 5) * Math.exp(-rolled / 60);
    } else if (grounder) {
      height = from[1] * (1 - r / land);
    } else {
      const v = r / land;
      height = mix(from[1], atBat.homeRun ? 15 : 0, v) + lift * land * v * (1 - v);
    }
    return [from[0] + Math.sin(direction) * r, Math.max(0, height), Math.cos(direction) * r];
  };
  if (grounder) return { at, landing: null };
  const landedAt = rolls ? 1 - (1 - land / reach) ** (2 / 3) : 1;
  return { at, landing: { u: landedAt, spot: at(landedAt) } };
}

/**
 * 맞은 공이 날아가는 시간(초). 높이 뜬 공일수록 길다. 카메라가 공을 따라가다 타구가 끝나는 자리로 당길 틈이 있어야 해서, 위에서 내려다본 그림
 * 한 장이던 때의 1.45배다(2027-01-03 사용자가 고른 시안의 빠르기)
 */
export function hitSeconds(atBat: ReplayAtBat): number {
  if (!atBat.hasHitPath) return 0;
  const angle = atBat.play.launchAngle ?? DEFAULT_LAUNCH_DEG;
  return atBat.homeRun ? 3.9 : angle > 45 ? 3.6 : angle > 8 ? 2.75 : 2.2;
}

/**
 * 스윙 장면의 시각: 공이 방망이에 닿는 순간을 0으로 한 실제 초(첫 값 = 준비 자세, 끝 값 = 마무리). scripts/atbat/render.mjs의 SWING_TIMES와 같아야 한다.
 * 화면에서 이웃한 두 장 사이가 화면 한두 장이 되게 scripts/atbat/times.mjs가 골랐고(손으로 고치지 않는다), 화면은 이웃한 두 장을 겹쳐 잇는다
 */
export const SWING_TIMES = [
  -1.15, -1.049, -0.982, -0.952, -0.93, -0.912, -0.896, -0.881, -0.867, -0.853, -0.839, -0.825, -0.811, -0.796, -0.781, -0.765, -0.748, -0.73,
  -0.709, -0.687, -0.663, -0.638, -0.613, -0.586, -0.555, -0.512, -0.46, -0.429, -0.407, -0.387, -0.368, -0.351, -0.334, -0.318, -0.302, -0.286,
  -0.271, -0.255, -0.239, -0.227, -0.219, -0.212, -0.205, -0.199, -0.193, -0.187, -0.181, -0.175, -0.167, -0.161, -0.155, -0.149, -0.143, -0.137,
  -0.131, -0.125, -0.119, -0.113, -0.107, -0.101, -0.095, -0.089, -0.083, -0.077, -0.071, -0.065, -0.059, -0.053, -0.047, -0.041, -0.035, -0.029,
  -0.023, -0.017, -0.011, -0.005, 0, 0.006, 0.012, 0.019, 0.026, 0.034, 0.042, 0.05, 0.059, 0.068, 0.078, 0.088, 0.099, 0.11,
  0.122, 0.134, 0.147, 0.16, 0.174, 0.189, 0.204, 0.219, 0.235, 0.251, 0.267, 0.283, 0.299, 0.315, 0.331, 0.347, 0.363, 0.379,
  0.4,
];
/** 안 치는 공이 스윙에서 벗어나는 장면: 앞발을 디딘 때(-0.167초). 그 뒤는 지켜보는 그림(c)을 쓴다 */
export const TAKE_FRAME = SWING_TIMES.indexOf(-0.167);
/**
 * 높은 공 스윙 그림(b)이 따로 있는 장면 [첫 장면, 끝 다음 장면): 앞발을 디딘 다음부터 마무리로 넘어가기 전(0.189초 앞)까지.
 * 그 밖은 낮은 공 그림(a)을 함께 쓴다(타자는 발을 디딜 때까지 공 높이를 모르고, 마무리 자세는 한 가지로 모았다)
 */
const HIGH_SWING = [TAKE_FRAME + 1, SWING_TIMES.indexOf(0.189)];
/**
 * 지켜보는 그림(c)의 진행: 디딘 채 공을 눈으로 따라가고(0 → 1), 공이 지나가면 일어서며 앞발을 끌어와 준비 자세로 돌아간다(1 → 2).
 * 0은 스윙의 TAKE_FRAME 장면, 2는 준비 자세 장면(0번)을 그대로 쓴다. scripts/atbat/render.mjs의 TAKE_STEPS와 같아야 한다(값은 scripts/atbat/times.mjs가 고른다)
 */
export const TAKE_STEPS = [
  0.095, 0.195, 0.3, 0.415, 0.54, 0.685, 0.86, 1, 1.135, 1.195, 1.245, 1.29, 1.33, 1.365, 1.405, 1.445, 1.485, 1.525,
  1.565, 1.605, 1.645, 1.685, 1.72, 1.755, 1.79, 1.83, 1.885,
];
/** 타자 그림 한 장이 덮는 상자(홈플레이트 끝이 원점인 화면 좌표 [왼쪽, 위, 오른쪽, 아래]). scripts/atbat/render.mjs의 BOX와 같아야 한다 */
export const BATTER_BOX = [-54, -238, 310, 174] as const;
/**
 * 공이 닿는 순간 방망이의 양 끝 [옆, 높이](피트): 낮은 공 스윙과 높은 공 스윙. 손이 쥔 쪽 35%는 뺐다.
 * 카메라에서 보이는 자리를 홈플레이트 앞 끝 면에 옮긴 값이라 공이 닿는 자리(pitchPath의 u = 1)와 바로 견줄 수 있다.
 * 좌타자 기준이고 우타자는 옆을 뒤집는다. 자세(scripts/atbat/lib/pose.cjs)에서 나온 값이라 손으로 고치지 않는다:
 * scripts/atbat/times.mjs가 찍는 값을 넣는다(--check가 어긋남을 잡는다)
 */
const CONTACT_BATS = {
  low: [[0.87, 2.8], [-0.438, 1.887]],
  high: [[0.907, 3.431], [-0.501, 2.724]],
} as const;
/**
 * 헛스윙에서 방망이가 번호 원에 닿아 보이는 거리(피트). 공이 닿는 순간 번호 원은 잠깐 1.45배로 커져 있다(atBatStage.ts의 drawMarker:
 * 반지름 16.7px + 흰 테 1.5px = 0.41피트). 여기에 방망이 굵은 쪽 반지름 0.11피트를 더했다. 원이 제 크기(11.5px)로 돌아왔을 때는
 * 방망이가 이미 지나간 뒤라, 제 크기로 재면(0.37) 닿는 순간에 겹치는 헛스윙이 남는다
 */
const TOUCH_FEET = 0.52;

export type Light = "day" | "night";

/**
 * 낮 경기인지 어림한다. 미국 동부 18시·서부 15시 전에 시작한 경기(UTC 15~21시)를 낮으로 본다.
 * 서버가 낮밤을 주지 않아 시작 시각으로만 가른다(돔·해 질 무렵은 구분하지 못한다)
 */
export function lightOf(startTimeKst: string): Light {
  const hour = new Date(startTimeKst).getUTCHours();
  return hour >= 15 && hour < 22 ? "day" : "night";
}

/**
 * 지금 메이저 팀 유니폼 그림이 있는 우리 타자(이름 → 팀·그림 묶음·서는 쪽). 그 팀 경기가 아니면(지난 팀·마이너) 이름 없는 그림을 쓴다.
 * 우타자 그림은 좌타자 그림을 좌우로 뒤집어 쓰므로 등 글씨를 미리 뒤집어 만들었다. 그래서 묶음마다 서는 쪽이 정해져 있다
 */
/**
 * 점수판에 켤 주자(1·2·3루). 타석이 끝나기 전(ended = false)에는 시작할 때 주자, 끝난 뒤에는 타석 뒤 주자다.
 * 타석 뒤 주자를 모르는 기록(그 값이 생기기 전에 받은 경기, 옛 서버)은 홈런·이닝 끝이면 비우고 그 밖에는 시작할 때 그대로 둔다
 */
export function runnersOn(atBat: ReplayAtBat, ended: boolean): [boolean, boolean, boolean] {
  const track = atBat.track;
  if (!track) return [false, false, false];
  if (ended) {
    const after = track.runnersAfter;
    if (after) return [after.first, after.second, after.third];
    if (atBat.homeRun || track.outsAfter >= 3) return [false, false, false];
  }
  return [track.onFirst, track.onSecond, track.onThird];
}

const UNIFORMS = new Map<string, { team: string; set: string; bats: "L" | "R" }>([
  ["이정후", { team: "SF", set: "sf51", bats: "L" }],
  ["송성문", { team: "SD", set: "sd24", bats: "L" }],
  ["김혜성", { team: "LAD", set: "lad6", bats: "L" }],
  ["김하성", { team: "DET", set: "det9", bats: "R" }],
]);
const PLAIN_UNIFORM = "plain";
/** 타자 그림 묶음 이름 모두. 묶음마다 public/atbat/v3 아래에 낮·밤 폴더가 있어야 한다(e2e/atbat-path.spec.ts가 본다) */
export const UNIFORM_SETS = [...[...UNIFORMS.values()].map((uniform) => uniform.set), PLAIN_UNIFORM];

/** 그 타석의 타자 그림 묶음과 서는 쪽. 투수 경기(pitcher)의 타석은 상대 타자라 이름 없는 그림이다 */
export function batterOf(
  line: Pick<GameLine, "nameKo" | "teamAbbr">,
  atBat: ReplayAtBat,
  pitcher: boolean,
): { uniform: string; bats: "L" | "R" } {
  const own = pitcher ? undefined : UNIFORMS.get(line.nameKo);
  const mine = own && own.team === line.teamAbbr ? own : null;
  const bats = atBat.track?.batSide ?? mine?.bats ?? "R";
  // 기록의 서는 쪽이 그림과 다르면(생길 일은 없다) 등 글씨가 거꾸로 보이므로 이름 없는 그림으로 바꾼다
  return { uniform: mine && mine.bats === bats ? mine.set : PLAIN_UNIFORM, bats };
}

const ASSETS = "/atbat/v3";

/** 타자가 그 공에 쓰는 그림 묶음: 낮은 공 스윙(low) · 높은 공 스윙(high) · 안 치고 지켜봄(take) */
export type BatterArt = "low" | "high" | "take";
/** 공이 닿는 자리에서 그 스윙의 방망이(선분)까지 거리(피트) */
function batGap(x: number, height: number, [[fromX, fromY], [toX, toY]]: (typeof CONTACT_BATS)["low" | "high"]): number {
  const along = ((x - fromX) * (toX - fromX) + (height - fromY) * (toY - fromY)) / ((toX - fromX) ** 2 + (toY - fromY) ** 2);
  const at = Math.min(1, Math.max(0, along));
  return Math.hypot(x - mix(fromX, toX, at), height - mix(fromY, toY, at));
}
/**
 * 방망이를 낸 공은 두 스윙 가운데 닿는 순간 방망이가 공에 더 가까운 쪽을 쓴다. 방망이는 손 쪽이 높고 끝이 낮게 비스듬해서
 * 공 높이만으로 가르면 안 된다: 같은 높이라도 몸쪽 공은 낮은 공 스윙이, 바깥쪽 공은 높은 공 스윙이 더 가깝게 지나간다.
 * 헛스윙은 가까운 쪽 방망이가 번호 원에 닿아 보이면 맞은 것처럼 보이므로 먼 쪽을 쓴다.
 * 2026 시즌 타자 다섯 명의 1,022타석에서 높이(2.66피트)로만 가를 때는 닿는 순간 커진 번호 원 기준으로 맞힌 공 1,540개의
 * 24%가 방망이와 떨어져 보이고 헛스윙 277개의 42%가 번호 원과 겹쳤다. 이 기준으로는 19%와 7%다(이슈 #664). 남은 7%는
 * 두 스윙 어느 쪽을 써도 겹치는 공이다. 스윙을 더 늘리지 않는 이유는 DESIGN.md '타자 움직임'에 있다. 궤적이 없는 공은 낮은 공 스윙이다
 */
export function batterArtOf(pitch: ReplayPitch, bats: "L" | "R"): BatterArt {
  if (!pitch.swing) return "take";
  if (!pitch.flight) return "low";
  const [x, height] = pitchPath(pitch.flight)(1);
  const side = bats === "L" ? x : -x;
  const low = batGap(side, height, CONTACT_BATS.low);
  const high = batGap(side, height, CONTACT_BATS.high);
  const near = high < low ? "high" : "low";
  if (pitch.swing === "miss" && Math.min(low, high) <= TOUCH_FEET) return near === "high" ? "low" : "high";
  return near;
}

/** 타자 그림 주소. frame은 스윙이면 SWING_TIMES의 번호, take면 TAKE_STEPS의 번호 */
export function batterUrl(uniform: string, light: Light, art: BatterArt, frame: number): string {
  const variant = art === "take" ? "c" : art === "high" && frame >= HIGH_SWING[0] && frame < HIGH_SWING[1] ? "b" : "a";
  return `${ASSETS}/${uniform}-${light}/${variant}${String(frame).padStart(3, "0")}.webp`;
}

/**
 * 그 장면에 그릴 타자 그림. 아직 못 받은 장면은 받은 것(has) 가운데 가장 가까운 장면으로 대신한다(느린 망에서 타자가 사라지지 않게).
 * 높은 공 스윙이 따로인 구간은 받은 높은 공 그림 가운데서 먼저 찾는다: 못 받은 장면을 같은 장면의 낮은 공 그림으로 대신하면,
 * 그림을 일부만 받은 동안 두 자세가 장면마다 번갈아 나와 겹쳐 보인다. 높은 공 그림이 하나도 없을 때만 낮은 공 그림으로 간다.
 * 하나도 없으면 null
 */
export function batterPick(art: BatterArt, frame: number, has: (art: BatterArt, frame: number) => boolean): [BatterArt, number] | null {
  const nearest = (kind: BatterArt, at: number, from: number, to: number): [BatterArt, number] | null => {
    for (let d = 0; d < to - from; d++) {
      for (const near of d === 0 ? [at] : [at - d, at + d]) if (near >= from && near < to && has(kind, near)) return [kind, near];
    }
    return null;
  };
  const low = (at: number) => nearest("low", at, 0, SWING_TIMES.length);
  if (art === "high" && frame >= HIGH_SWING[0] && frame < HIGH_SWING[1]) return nearest("high", frame, HIGH_SWING[0], HIGH_SWING[1]) ?? low(frame);
  // 지켜보는 그림을 하나도 못 받았으면 공이 지나가기 전은 디딘 장면, 지나간 뒤는 준비 자세로
  if (art === "take") return nearest("take", frame, 0, TAKE_STEPS.length) ?? low(TAKE_STEPS[frame] <= 1 ? TAKE_FRAME : 0);
  return low(frame);
}

/**
 * 한 타석에 필요한 타자 그림 주소 모두를 받을 차례대로 네 묶음으로 나눈 것. 높은 공 스윙·지켜보는 그림은 그런 공이 있는 타석만 받는다.
 * 방망이를 내는 공이 없는 타석(볼넷, 서서 당한 삼진)은 앞발을 디딘 장면(TAKE_FRAME)까지만 받는다: 그 뒤 스윙 장면은 그릴 일이 없다.
 * 첫 묶음은 여덟 장에 한 장꼴로 움직임 전체를 덮고, 다음 묶음들이 그 사이를 채운다(네 장에 한 장 → 두 장에 한 장 → 나머지).
 * 느린 망에서 다 받기 전에 재생이 시작돼도 받은 그림이 움직임 전체에 고루 퍼져 있어, 타자가 성기게라도 끝까지 움직인다
 * (화면은 못 받은 장면을 가까운 장면으로 대신한다). 장면 번호 차례로 받으면 뒤쪽 장면이 없어 타자가 멈춰 있다
 */
export function batterUrls(uniform: string, light: Light, pitches: ReplayPitch[], bats: "L" | "R"): string[][] {
  const arts = new Set(pitches.map((pitch) => batterArtOf(pitch, bats)));
  const swings = arts.has("low") || arts.has("high") ? SWING_TIMES.length : TAKE_FRAME + 1;
  const frames: [BatterArt, number][] = Array.from({ length: swings }, (_, frame) => ["low", frame]);
  if (arts.has("high")) for (let frame = HIGH_SWING[0]; frame < HIGH_SWING[1]; frame++) frames.push(["high", frame]);
  if (arts.has("take")) for (let frame = 0; frame < TAKE_STEPS.length; frame++) frames.push(["take", frame]);
  return [8, 4, 2, 1].map((every, n, steps) =>
    frames.filter(([, frame]) => steps.findIndex((step) => frame % step === 0) === n).map(([art, frame]) => batterUrl(uniform, light, art, frame)),
  );
}

/** 구장 배경: 타자 뒤에서 본 그림(zone)과, 홈 뒤 높은 자리에서 둘러본 파노라마 두 장(전체 wide · 외야만 촘촘한 far) */
export function parkUrl(view: "zone" | "wide" | "far", light: Light): string {
  return view === "zone" ? `${ASSETS}/bg-${light}.jpg` : `${ASSETS}/${view}-${light}.webp`;
}
