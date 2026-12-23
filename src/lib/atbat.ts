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
  /** 타석이 끝났는지(이닝이 주루사로 끝나 타석이 중간에 끊기면 false) */
  ended: boolean;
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
    const ended =
      lastCall === "IN_PLAY" || lastCall === "HIT_BY_PITCH" || WALKS.has(play.eventType) || STRIKEOUTS.has(play.eventType);
    const reached = HITS.has(play.eventType) || WALKS.has(play.eventType);
    const out = track != null && track.outsAfter > track.outsBefore;
    const count = track?.pitches.length ?? 0;
    return {
      play,
      track,
      pitches: track?.pitches.map((pitch, i) => toPitch(pitch, i === count - 1, ended, reached, out)) ?? [],
      ended,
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

/**
 * 친 공이 맞은 자리(u = 0)에서 떨어지거나 잡힌 자리(u = 1)까지의 길. 끝 자리와 발사각은 기록이고 사이의 곡선은 어림이다.
 * 땅볼(발사각 8도 아래)은 튀며 굴러가고, 홈런은 담장 밖까지 간다
 */
export function hitPath(atBat: ReplayAtBat): ((u: number) => Vec3) | null {
  const spot = atBat.track?.hitSpot;
  if (!atBat.hasHitPath || !spot) return null;
  const lastFlight = atBat.pitches.at(-1)?.flight;
  const from: Vec3 = lastFlight ? pitchPath(lastFlight)(1) : [0, 2.5, PLATE_FRONT];
  const direction = Math.atan2(spot.x, spot.y);
  const launch = ((atBat.play.launchAngle ?? DEFAULT_LAUNCH_DEG) * Math.PI) / 180;
  const reach = atBat.homeRun ? Math.max(Math.hypot(spot.x, spot.y), fenceAt(direction) + 16) : Math.hypot(spot.x, spot.y);
  const grounder = launch <= 0.14;
  return (u) => {
    const r = reach * (grounder ? 1 - (1 - u) ** 1.5 : u * (1.12 - 0.12 * u));
    let height: number;
    if (grounder) {
      const firstBounce = Math.max(6, Math.min(reach * 0.6, from[1] / Math.max(0.1, Math.tan(-launch))));
      height =
        r < firstBounce
          ? from[1] * (1 - r / firstBounce)
          : Math.abs(Math.sin(((r - firstBounce) / (reach / 4)) * Math.PI)) * 7 * Math.exp(-(r - firstBounce) / 60);
    } else {
      height = mix(from[1], atBat.homeRun ? 15 : 0, u) + Math.tan(launch) * reach * u * (1 - u) * (launch < 0.7 ? 1.95 : 1.45);
    }
    return [from[0] + Math.sin(direction) * r, Math.max(0, height), Math.cos(direction) * r];
  };
}

/** 타구 화면에서 공이 날아가는 시간(초). 높이 뜬 공일수록 길다 */
export function hitSeconds(atBat: ReplayAtBat): number {
  if (!atBat.hasHitPath) return 0;
  const angle = atBat.play.launchAngle ?? DEFAULT_LAUNCH_DEG;
  return atBat.homeRun ? 2.7 : angle > 45 ? 2.5 : angle > 8 ? 1.9 : 1.5;
}

/** 스윙 장면의 시각(0 = 준비, 1 = 공이 방망이에 닿는 순간). scripts/atbat/render.mjs의 SWING_TIMES와 같아야 한다 */
export const SWING_TIMES = [0, 0.2, 0.4, 0.55, 0.68, 0.76, 0.82, 0.87, 0.92, 0.96, 1, 1.05, 1.11, 1.18, 1.27, 1.38, 1.55, 1.8];
/** 높은 공 스윙 그림(b)이 따로 있는 첫 장면. 그 앞 장면은 낮은 공 그림(a)을 함께 쓴다 */
const HIGH_SWING_FROM = 5;
/** 이 높이(피트)보다 높게 들어온 공에는 높은 공 스윙 그림을 쓴다 */
export const HIGH_BALL_FEET = 2.62;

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

const ASSETS = "/atbat/v1";

/** 타자 그림 주소. frame은 SWING_TIMES의 번호 */
export function batterUrl(uniform: string, light: Light, high: boolean, frame: number): string {
  const variant = high && frame >= HIGH_SWING_FROM ? "b" : "a";
  return `${ASSETS}/${uniform}-${light}/${variant}${String(frame).padStart(2, "0")}.webp`;
}

/** 한 타석에 필요한 타자 그림 주소 모두(높은 공이 있으면 높은 스윙 그림까지) */
export function batterUrls(uniform: string, light: Light, withHigh: boolean): string[] {
  const urls = SWING_TIMES.map((_, frame) => batterUrl(uniform, light, false, frame));
  if (withHigh) for (let frame = HIGH_SWING_FROM; frame < SWING_TIMES.length; frame++) urls.push(batterUrl(uniform, light, true, frame));
  return urls;
}

/** 구장 배경: 타자 뒤에서 본 그림(zone)과 위에서 본 그림(field) */
export function parkUrl(view: "zone" | "field", light: Light): string {
  return `${ASSETS}/${view === "zone" ? "bg" : "field"}-${light}.jpg`;
}
