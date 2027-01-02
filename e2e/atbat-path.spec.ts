import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  BATTER_BOX,
  SWING_TIMES,
  TAKE_FRAME,
  TAKE_STEPS,
  UNIFORM_SETS,
  batterArtOf,
  batterPick,
  batterUrls,
  carryOf,
  fenceAt,
  hitPath,
  type BatterArt,
  type ReplayAtBat,
  type ReplayPitch,
} from "../src/lib/atbat";
import { LIVE_LIFT, PANORAMAS, PANORAMA_HALF, drawnAt, liveProject, liveTrack } from "../src/lib/atbatCamera";
import { AFTERMATH, HOLD, STAGE_HEIGHT, hitClock } from "../src/components/player/atBatStage";

// 타구 길 계산(src/lib/atbat.ts, 화면 없이 계산만 본다).
// MLB의 타구 자리는 공이 떨어진 곳이 아니라 야수가 처음 잡은 곳이고, 비거리는 처음 땅에 닿은(또는 뜬 채 잡힌) 곳까지다.
// 둘을 같은 자리로 그리면 40m 날아가 73m 지점에서 잡힌 안타가 73m 날아간 것처럼 보인다(이슈 #650 2차 리뷰)

type Ball = { x: number; y: number; launchAngle: number | null; distanceM: number | null; homeRun?: boolean; out?: boolean };

function atBat(ball: Ball): ReplayAtBat {
  return {
    play: { launchAngle: ball.launchAngle, distanceM: ball.distanceM, eventType: ball.homeRun ? "home_run" : ball.out ? "field_out" : "single" },
    track: { hitSpot: { x: ball.x, y: ball.y } },
    pitches: [],
    reached: !ball.out,
    homeRun: ball.homeRun ?? false,
    hasHitPath: true,
  } as unknown as ReplayAtBat;
}

/** 홈에서 그 자리까지 땅 위 거리(피트) */
const reach = (spot: [number, number, number]) => Math.hypot(spot[0], spot[2]);

test("땅에 떨어진 뒤 굴러간 안타는 비거리 지점에 먼저 떨어지고, 야수가 잡은 자리에서 끝난다", () => {
  // 발사각 10도, 비거리 40m(131피트), 중견수가 240피트에서 잡음(시험 자료 823471의 9회 안타)
  const path = hitPath(atBat({ x: -2.3, y: 240.1, launchAngle: 10, distanceM: 40 }));
  expect(path).not.toBeNull();
  const landing = path!.landing;
  expect(landing).not.toBeNull();
  expect(reach(landing!.spot)).toBeCloseTo(131.2, 0);
  expect(landing!.spot[1]).toBeCloseTo(0, 1);
  expect(landing!.u).toBeGreaterThan(0.2);
  expect(landing!.u).toBeLessThan(0.8);
  const end = path!.at(1);
  expect(end[0]).toBeCloseTo(-2.3, 1);
  expect(end[2]).toBeCloseTo(240.1, 1);
  // 떨어지기 전에는 떠 있고, 떨어진 뒤에는 낮게 굴러간다. 뒤로 가는 구간은 없다
  expect(path!.at(landing!.u / 2)[1]).toBeGreaterThan(4);
  let before = 0;
  for (let n = 0; n <= 40; n++) {
    const u = n / 40;
    const at = path!.at(u);
    expect(reach(at)).toBeGreaterThanOrEqual(before - 0.001);
    before = reach(at);
    if (u > landing!.u) expect(at[1]).toBeLessThan(6);
  }
});

test("뜬 채 잡힌 타구는 잡힌 자리가 곧 떨어진 자리다", () => {
  // 발사각 18도, 비거리 85m(279피트), 277.5피트에서 잡힘(같은 경기 7회 직선타)
  const path = hitPath(atBat({ x: 130.3, y: 245, launchAngle: 18, distanceM: 85 }));
  expect(path!.landing!.u).toBe(1);
  expect(reach(path!.landing!.spot)).toBeCloseTo(Math.hypot(130.3, 245), 1);
  expect(reach(path!.at(1))).toBeCloseTo(Math.hypot(130.3, 245), 1);
});

test("안타가 아닌 높이 뜬 공은 잡은 자리가 비거리보다 길게 찍혀도 떨어져 굴러간 것으로 그리지 않는다", () => {
  // 잡은 자리는 구장 그림 좌표에서 어림한 값이라 뜬공도 비거리와 어긋난다.
  // 발사각 67도, 비거리 45m(148피트), 3루수가 171피트에서 잡은 뜬공(서버 기록에서 본 타구)
  const popUp = hitPath(atBat({ x: -120, y: 122, launchAngle: 67, distanceM: 45, out: true }));
  expect(popUp!.landing!.u).toBe(1);
  expect(reach(popUp!.landing!.spot)).toBeCloseTo(Math.hypot(120, 122), 1);
  // 끝까지 떠서 간다: 길의 4분의 3 지점에서도 공이 높이 떠 있다
  expect(popUp!.at(0.75)[1]).toBeGreaterThan(20);
  // 같은 자리 · 같은 비거리의 안타는 떨어진 뒤 굴러가 잡힌 것이다
  const hit = hitPath(atBat({ x: -120, y: 122, launchAngle: 67, distanceM: 45 }));
  expect(hit!.landing!.u).toBeLessThan(1);
  expect(reach(hit!.landing!.spot)).toBeCloseTo(45 * 3.281, 0);
  // 낮게 떠서 한 번 튄 뒤 잡힌 땅볼 아웃(발사각 5도, 비거리 36m, 181피트에서 잡힘)은 그대로 떨어져 굴러간다
  const hopper = hitPath(atBat({ x: 40, y: 176.5, launchAngle: 5, distanceM: 36, out: true }));
  expect(hopper!.landing!.u).toBeLessThan(1);
  expect(reach(hopper!.landing!.spot)).toBeCloseTo(36 * 3.281, 0);
});

test("홈 근처에서 잡힌 뜬공은 비거리가 땅볼만큼 짧아도 땅볼로 그리지 않는다", () => {
  // 발사각 67도, 비거리 9m, 투수가 17피트 앞에서 잡은 번트 뜬공(서버 기록에서 본 타구)
  const bunt = hitPath(atBat({ x: 4, y: 17, launchAngle: 67, distanceM: 9, out: true }));
  expect(bunt!.landing).not.toBeNull();
  expect(bunt!.landing!.u).toBe(1);
  expect(bunt!.at(0.5)[1]).toBeGreaterThan(8);
  expect(reach(bunt!.at(1))).toBeCloseTo(Math.hypot(4, 17), 1);
  // 같은 자리 · 같은 비거리라도 낮게 깔린 땅볼 아웃은 그대로 굴러간다
  expect(hitPath(atBat({ x: 4, y: 17, launchAngle: -20, distanceM: 2, out: true }))!.landing).toBeNull();
});

test("홈 뒤에서 잡힌 파울 뜬공은 방향을 살려 홈 뒤 18피트까지만 간다", () => {
  // 발사각 82도, 비거리 8m, 포수가 홈 뒤 42피트에서 잡음(서버 기록에서 본 타구)
  const foul = hitPath(atBat({ x: 28, y: -42, launchAngle: 82, distanceM: 8, out: true }));
  const end = foul!.at(1);
  expect(end[2]).toBeCloseTo(-18, 1);
  expect(end[0] / end[2]).toBeCloseTo(28 / -42, 2);
  expect(foul!.landing!.u).toBe(1);
  for (let n = 0; n <= 20; n++) expect(foul!.at(n / 20)[2]).toBeGreaterThanOrEqual(-18.01);
  // 홈 뒤라도 그 안에서 잡힌 공은 잡힌 자리 그대로다
  const near = hitPath(atBat({ x: 1, y: -10, launchAngle: 86, distanceM: 2, out: true }));
  expect(near!.at(1)[2]).toBeCloseTo(-10, 1);
});

test("땅볼은 떨어진 자리가 따로 없고 야수가 잡은 자리까지 굴러간다", () => {
  // 발사각 -17도, 비거리 2m, 우익수 앞 261피트에서 잡힘(같은 경기 2회 안타)
  const path = hitPath(atBat({ x: 146, y: 216.4, launchAngle: -17, distanceM: 2 }));
  expect(path!.landing).toBeNull();
  expect(reach(path!.at(1))).toBeCloseTo(Math.hypot(146, 216.4), 1);
  // 비거리를 모르는 옛 기록도 낮은 발사각이면 땅볼로 그린다
  expect(hitPath(atBat({ x: 146, y: 216.4, launchAngle: -17, distanceM: null }))!.landing).toBeNull();
});

test("낮게 떠서 야수까지 간 직선타는 발사각이 낮아도 땅볼로 그리지 않는다", () => {
  // 발사각 6도, 비거리 40m, 40m 지점에서 잡힘(운영 응답에서 본 타구)
  const path = hitPath(atBat({ x: 51, y: 121, launchAngle: 6, distanceM: 40 }));
  expect(path!.landing!.u).toBe(1);
  expect(path!.at(0.5)[1]).toBeGreaterThan(2);
});

test("홈런이 아닌 타구는 그림 속 담장 안에서 끝나고, 홈런은 담장 밖에서 끝난다", () => {
  // 실제 구장은 그림(가운데 398피트)보다 깊은 곳이 있다. 가운데 담장 앞 415피트에서 잡힌 뜬공
  const deep = hitPath(atBat({ x: 0, y: 415, launchAngle: 27, distanceM: 126 }));
  expect(reach(deep!.at(1))).toBeLessThan(fenceAt(0));
  expect(reach(deep!.landing!.spot)).toBeLessThan(fenceAt(0));
  // 담장까지 굴러간 2루타: 떨어진 자리도 끝점도 담장 안
  const rolled = hitPath(atBat({ x: 0, y: 410, launchAngle: 20, distanceM: 110 }));
  expect(reach(rolled!.at(1))).toBeLessThan(fenceAt(0));
  expect(reach(rolled!.landing!.spot)).toBeCloseTo(110 * 3.281, 0);
  const homer = hitPath(atBat({ x: 0, y: 380, launchAngle: 28, distanceM: 125, homeRun: true }));
  expect(reach(homer!.at(1))).toBeGreaterThan(fenceAt(0));
  expect(homer!.landing!.u).toBe(1);
});

test("땅볼의 비거리는 날아간 거리가 아니라서 보이지 않고, 떠서 간 타구와 홈런의 비거리는 보인다", () => {
  expect(carryOf(atBat({ x: 146, y: 216.4, launchAngle: -17, distanceM: 2 }).play)).toBeNull();
  expect(carryOf(atBat({ x: 0, y: 100, launchAngle: 4, distanceM: 5 }).play)).toBeNull();
  expect(carryOf(atBat({ x: -2.3, y: 240.1, launchAngle: 10, distanceM: 40 }).play)).toBe(40);
  expect(carryOf(atBat({ x: 0, y: 380, launchAngle: 28, distanceM: 125, homeRun: true }).play)).toBe(125);
  expect(carryOf(atBat({ x: 0, y: 380, launchAngle: 28, distanceM: null }).play)).toBeNull();
});

test("아주 높이 뜬 공은 꼭대기를 낮추고, 보통 뜬공의 높이는 그대로다", () => {
  const peak = (ball: Parameters<typeof atBat>[0]) => {
    const path = hitPath(atBat(ball))!;
    return Math.max(...Array.from({ length: 101 }, (_, i) => path.at(i / 100)[1]));
  };
  // 발사각 78도로 150피트쯤 간 내야 뜬공: 식 그대로면 260피트를 넘어, 길 전체를 담은 화면에서 구장이 너무 작아진다
  expect(peak({ x: 30, y: 150, launchAngle: 78, distanceM: 47, out: true })).toBeLessThan(190);
  expect(peak({ x: 2, y: 18, launchAngle: 89, distanceM: 6, out: true })).toBeLessThan(190);
  // 67도 171피트 뜬공은 상한에 닿지 않는다(tan 67° × 1.45 × 171 / 4 ≈ 146)
  const usual = peak({ x: -120, y: 122, launchAngle: 67, distanceM: 52, out: true });
  expect(usual).toBeGreaterThan(140);
  expect(usual).toBeLessThan(155);
});

// 타구 화면의 카메라(src/lib/atbatCamera.ts). 2026 시즌 서버 기록에서 고른 타구들이다. 기록 430개를 모두 돌려 보고,
// 공이 화면 밖으로 나가던 것(홈 근처에 아주 높이 뜬 공)을 넣었다
const BATTED: [string, Ball][] = [
  ["오른쪽 홈런", { x: 289.3, y: 306.4, launchAngle: 33, distanceM: 115, homeRun: true }],
  ["왼쪽 깊은 뜬공", { x: -215.6, y: 216, launchAngle: 32, distanceM: 93, out: true }],
  ["떨어진 뒤 구른 안타", { x: 131.7, y: 245.8, launchAngle: 11, distanceM: 59 }],
  ["선을 따라 구른 2루타", { x: 198.3, y: 247, launchAngle: 3, distanceM: 28 }],
  ["내야 땅볼", { x: 28.5, y: 117.7, launchAngle: -19, distanceM: 2, out: true }],
  ["3루 쪽 파울 뜬공", { x: -86.9, y: 9.1, launchAngle: 79, distanceM: 27, out: true }],
  ["포수 뒤 파울 뜬공", { x: -22.4, y: -36.3, launchAngle: 88, distanceM: 9, out: true }],
  ["홈 앞 번트", { x: 1.4, y: -3.3, launchAngle: 34, distanceM: 4, out: true }],
];
for (const width of [320, 375, 576]) {
  test(`타구 화면은 공을 놓치지 않고, 마지막에 홈부터 타구 길 전체를 담는다(무대 폭 ${width}px)`, () => {
    for (const [name, ball] of BATTED) {
      const hit = hitPath(atBat(ball))!;
      const { land, flown } = hitClock(atBat(ball));
      const camera = liveTrack(hit, flown, land, width);
      const inside = (after: number, u: number, what: string) => {
        const [x, y] = liveProject(camera(after), width)(...drawnAt(hit, u, LIVE_LIFT));
        expect(x, `${name} ${what} 가로 ${after.toFixed(2)}초`).toBeGreaterThan(0);
        expect(x, `${name} ${what} 가로 ${after.toFixed(2)}초`).toBeLessThan(width);
        expect(y, `${name} ${what} 세로 ${after.toFixed(2)}초`).toBeGreaterThan(0);
        expect(y, `${name} ${what} 세로 ${after.toFixed(2)}초`).toBeLessThan(STAGE_HEIGHT);
      };
      const finish = land + AFTERMATH;
      for (let after = HOLD; after <= finish; after += 1 / 30) {
        inside(after, flown(after), "공");
        // 구장 그림이 덮지 않는 곳은 비어 보인다
        const { focal, yaw, hy } = camera(after);
        expect(Math.abs(yaw) + Math.atan(width / 2 / focal), name).toBeLessThan(PANORAMA_HALF);
        expect(hy / focal, name).toBeLessThan(PANORAMAS.wide.top);
        expect((hy - STAGE_HEIGHT) / focal, name).toBeGreaterThan(PANORAMAS.wide.bottom);
      }
      for (let n = 0; n <= 20; n++) inside(finish, n / 20, "길");
    }
  });
}

test("타구 화면의 구장 그림은 화면과 같은 카메라 값으로 뽑은 것이다", () => {
  // 어긋나면 공이 그림 속 구장과 다른 자리에 떨어진다. 스크립트는 불러오면 그림을 뽑기 시작해서 글자로 읽는다
  const script = readFileSync("scripts/atbat/render.mjs", "utf8");
  const camera = readFileSync("src/lib/atbatCamera.ts", "utf8");
  const number = (text: string, pattern: RegExp) => Number(pattern.exec(text)?.[1]);
  expect(script).toContain(`const LIVE_CAMERA = [0, ${number(camera, /^const HEIGHT = (.+);$/m)}, -${number(camera, /^const BACK = (.+);$/m)}];`);
  expect(number(script, /^const PANORAMA_HALF = (.+);$/m)).toBe(PANORAMA_HALF);
  for (const [view, { top, bottom, density }] of Object.entries(PANORAMAS)) {
    expect(script).toContain(`${view}: { top: ${top}, bottom: ${bottom}, density: ${density},`);
    for (const light of ["day", "night"]) expect(existsSync(`public/atbat/v3/${view}-${light}.webp`)).toBe(true);
  }
});

test("타석에 든 공에 맞는 타자 그림만 받는다", () => {
  // 손을 떠난 높이만 다른 두 공: 홈플레이트를 1.9피트(낮은 공)와 3.5피트(높은 공)에서 지난다
  const pitch = (swing: ReplayPitch["swing"], z0: number) =>
    ({ swing, flight: { x0: 0, y0: 50, z0, vx0: 0, vy0: -130, vz0: -4, ax: 0, ay: 25, az: -15, plateTime: 0.4, extension: 6 } }) as ReplayPitch;
  const low = batterUrls("plain", "day", [pitch("hit", 4.6)], "L").flat();
  const high = batterUrls("plain", "day", [pitch("hit", 6.2)], "L").flat();
  const both = batterUrls("plain", "day", [pitch(null, 6.2), pitch("hit", 4.6)], "L").flat();
  const take = batterUrls("plain", "day", [pitch(null, 6.2), pitch(null, 4.6)], "L").flat();
  // 낮은 공 스윙은 장면마다 한 장, 높은 공 스윙은 낮은 공과 자세가 다른 장면만 더, 안 치는 공은 지켜보는 그림만 더 받는다
  expect(low).toHaveLength(SWING_TIMES.length);
  expect(low.every((url) => /\/a\d{3}\.webp$/.test(url))).toBe(true);
  expect(high.length).toBeGreaterThan(low.length);
  expect(high.filter((url) => /\/b\d{3}\.webp$/.test(url))).toHaveLength(high.length - low.length);
  expect(both.filter((url) => /\/c\d{3}\.webp$/.test(url))).toHaveLength(TAKE_STEPS.length);
  expect(both).toHaveLength(low.length + TAKE_STEPS.length);
  // 방망이를 내는 공이 없는 타석(볼넷, 서서 당한 삼진)은 앞발을 디딘 장면까지만 받는다. 그 뒤 스윙 장면은 그릴 일이 없다
  const swings = take.flatMap((url) => /\/a(\d{3})\.webp$/.exec(url)?.[1] ?? []).map(Number);
  expect(swings.sort((a, b) => a - b)).toEqual(Array.from({ length: TAKE_FRAME + 1 }, (_, frame) => frame));
  expect(take).toHaveLength(TAKE_FRAME + 1 + TAKE_STEPS.length);
});

test("방망이를 낸 공에는 닿는 순간 방망이가 공에 더 가까운 스윙 그림을 쓰고, 헛스윙에는 닿아 보이지 않는 쪽을 쓴다", () => {
  // 홈플레이트 앞 끝을 [옆, 높이](피트)에서 지나는 공. 옆은 포수가 볼 때 오른쪽이 +라서, + 쪽이 좌타자의 몸쪽이다
  const pitch = (swing: ReplayPitch["swing"], x: number, height: number) =>
    ({ swing, flight: { x0: x, y0: 50, z0: height, vx0: 0, vy0: -130, vz0: 0, ax: 0, ay: 0, az: 0, plateTime: 0.4, extension: 6 } }) as ReplayPitch;
  // 닿는 순간 방망이는 손 쪽이 높고 끝이 낮다. 높이로만 가르던 경계(2.66피트)의 공도 몸쪽이면 낮은 공 스윙이, 바깥쪽이면 높은 공 스윙이 지나간다
  expect(batterArtOf(pitch("hit", 0.6, 2.66), "L")).toBe("low");
  expect(batterArtOf(pitch("hit", -0.4, 2.66), "L")).toBe("high");
  // 우타자는 좌우가 반대다
  expect(batterArtOf(pitch("hit", -0.6, 2.66), "R")).toBe("low");
  expect(batterArtOf(pitch("hit", 0.4, 2.66), "R")).toBe("high");
  // 가운데로 온 공은 높이대로다
  expect(batterArtOf(pitch("hit", 0, 1.9), "L")).toBe("low");
  expect(batterArtOf(pitch("hit", 0, 3.3), "L")).toBe("high");
  // 헛스윙: 가까운 쪽 방망이가 공 자리를 지나가면 맞은 것처럼 보이므로 다른 쪽 스윙을 쓴다. 같은 공을 맞혔으면 가까운 쪽이다
  expect(batterArtOf(pitch("miss", 0, 2.2), "L")).toBe("high");
  expect(batterArtOf(pitch("hit", 0, 2.2), "L")).toBe("low");
  expect(batterArtOf(pitch("miss", 0, 3), "L")).toBe("low");
  expect(batterArtOf(pitch("hit", 0, 3), "L")).toBe("high");
  // 어느 방망이에도 닿아 보이지 않는 헛스윙(땅에 떨어지는 공)은 가까운 쪽 그대로다
  expect(batterArtOf(pitch("miss", 0, 0.9), "L")).toBe("low");
  // 닿아 보이는 거리(0.52피트)의 안팎: 낮은 공 방망이 가운데에서 아래로 0.47피트 떨어진 헛스윙은 번호 원이 방망이에 겹치므로 높은 공 스윙,
  // 0.57피트 떨어진 헛스윙은 겹치지 않으므로 가까운 낮은 공 스윙 그대로다
  expect(batterArtOf(pitch("miss", 0.485, 1.958), "L")).toBe("high");
  expect(batterArtOf(pitch("miss", 0.542, 1.876), "L")).toBe("low");
  // 방망이에서 손이 쥔 쪽은 재지 않는다: 몸쪽으로 깊이 들어온 공은 낮은 공 방망이를 손 쪽으로 늘인 선에는 가깝지만(0.11피트),
  // 실제 방망이까지는 높은 공 스윙이 더 가깝다
  expect(batterArtOf(pitch("hit", 1.4, 3.3), "L")).toBe("high");
  // 방망이를 내지 않은 공은 지켜보는 그림이고, 궤적이 없는 스윙은 낮은 공 스윙이다
  expect(batterArtOf(pitch(null, 0, 2.2), "L")).toBe("take");
  expect(batterArtOf({ swing: "hit", flight: null } as ReplayPitch, "L")).toBe("low");
});

test("그림을 일부만 받은 동안 높은 공 스윙은 받은 높은 공 그림끼리 잇고, 낮은 공 그림과 번갈아 쓰지 않는다", () => {
  // 묶음을 성긴 것부터 받으므로(8 → 4 → 2장에 한 장) 높은 공 그림은 한동안 일부 장면에만 있다. 못 받은 장면을 같은 장면의
  // 낮은 공 그림으로 대신하면 두 자세가 장면마다 번갈아 나와, 스윙 내내 방망이가 두 겹으로 보인다(공이 닿는 순간 방망이 끝이 37px 다르다)
  const pitch = { swing: "hit", flight: { x0: 0, y0: 50, z0: 6.2, vx0: 0, vy0: -130, vz0: -4, ax: 0, ay: 25, az: -15, plateTime: 0.4, extension: 6 } } as ReplayPitch;
  const high = batterUrls("plain", "day", [pitch], "L")
    .flat()
    .flatMap((url) => /\/b(\d{3})\.webp$/.exec(url)?.[1] ?? [])
    .map(Number)
    .sort((a, b) => a - b);
  for (const every of [8, 4, 2]) {
    const has = (_: BatterArt, frame: number) => frame % every === 0;
    for (const frame of high) {
      const pick = batterPick("high", frame, has);
      expect(pick?.[0], `${every}장에 한 장, 장면 ${frame}`).toBe("high");
      expect(Math.abs(pick![1] - frame), `${every}장에 한 장, 장면 ${frame}`).toBeLessThan(every);
    }
  }
  // 높은 공 그림을 하나도 못 받았으면 같은 장면의 낮은 공 그림으로 간다
  expect(batterPick("high", high[10], (art) => art === "low")).toEqual(["low", high[10]]);
  // 높은 공 스윙이 낮은 공과 같은 자세인 구간은 낮은 공 그림 그대로다
  expect(batterPick("high", high[0] - 1, () => true)).toEqual(["low", high[0] - 1]);
  // 지켜보는 그림을 하나도 못 받았으면 공이 지나가기 전은 디딘 장면, 지나간 뒤는 준비 자세다
  expect(batterPick("take", 0, (art) => art === "low")).toEqual(["low", TAKE_FRAME]);
  expect(batterPick("take", TAKE_STEPS.length - 1, (art) => art === "low")).toEqual(["low", 0]);
  expect(batterPick("low", 5, () => false)).toBeNull();
});

test("타자 그림은 움직임 전체를 성기게 덮는 묶음부터 받는다", () => {
  // 느린 망에서 다 받기 전에 재생이 시작돼도 타자가 끝까지 움직이려면, 먼저 받는 묶음이 처음부터 끝까지 고루 퍼져 있어야 한다
  const pitch = (swing: ReplayPitch["swing"], z0: number) =>
    ({ swing, flight: { x0: 0, y0: 50, z0, vx0: 0, vy0: -130, vz0: -4, ax: 0, ay: 25, az: -15, plateTime: 0.4, extension: 6 } }) as ReplayPitch;
  const groups = batterUrls("plain", "day", [pitch("hit", 4.6), pitch("hit", 6.2), pitch(null, 6.2)], "L");
  const frames = (urls: string[], kind: string) => urls.flatMap((url) => new RegExp(`/${kind}(\\d{3})\\.webp$`).exec(url)?.[1] ?? []).map(Number);
  // 첫 묶음의 낮은 공 스윙은 준비 자세(0번)부터 여덟 장 간격이고, 마지막 장면에서 여덟 장 안쪽까지 온다
  const first = frames(groups[0], "a");
  expect(first[0]).toBe(0);
  expect(first.every((frame, n) => n === 0 || frame - first[n - 1] === 8)).toBe(true);
  expect(SWING_TIMES.length - 1 - first[first.length - 1]).toBeLessThan(8);
  expect(frames(groups[0], "b").length).toBeGreaterThan(0);
  expect(frames(groups[0], "c").length).toBeGreaterThan(0);
  // 묶음이 뒤로 갈수록 그 사이를 채우고, 모두 합치면 장면마다 한 장씩이다
  expect(new Set(groups.flat()).size).toBe(groups.flat().length);
  expect(frames(groups.flat(), "a").sort((a, b) => a - b)).toEqual(SWING_TIMES.map((_, frame) => frame));
});

test("유니폼 묶음마다 화면이 달라고 할 타자 그림이 모두 있고, 화면과 같은 장면 값으로 뽑은 것이다", () => {
  // 유니폼을 더하고 그림을 안 뽑았거나, 장면 값을 바꾸고 일부만 다시 뽑았거나, 뽑다가 끊겼으면 여기서 걸린다(시험은 저장소 맨 위에서 돈다)
  const pitch = (swing: ReplayPitch["swing"], z0: number) =>
    ({ swing, flight: { x0: 0, y0: 50, z0, vx0: 0, vy0: -130, vz0: -4, ax: 0, ay: 25, az: -15, plateTime: 0.4, extension: 6 } }) as ReplayPitch;
  const every = [pitch("hit", 4.6), pitch("hit", 6.2), pitch(null, 6.2)];
  for (const uniform of UNIFORM_SETS) {
    for (const light of ["day", "night"] as const) {
      const urls = batterUrls(uniform, light, every, "L").flat();
      for (const url of urls) expect(existsSync(`public${url}`), url).toBe(true);
      // 화면이 높은 공 그림(b)을 달라고 하는 장면의 앞뒤가, 그림을 뽑을 때 높은 공 스윙을 따로 그린 구간의 양 끝(split · merge)이어야 한다
      // 받는 차례는 장면 번호순이 아니라서(성긴 묶음부터) 번호순으로 놓고 본다
      const high = urls
        .flatMap((url) => /\/b(\d{3})\.webp$/.exec(url)?.[1] ?? [])
        .map(Number)
        .sort((a, b) => a - b);
      const scenes = JSON.parse(readFileSync(`public/atbat/v3/${uniform}-${light}/scenes.json`, "utf8"));
      expect(scenes, `${uniform}-${light}`).toEqual({
        swingTimes: SWING_TIMES,
        takeSteps: TAKE_STEPS,
        box: [...BATTER_BOX],
        split: SWING_TIMES[high[0] - 1],
        merge: SWING_TIMES[high[high.length - 1] + 1],
        takeAt: SWING_TIMES[TAKE_FRAME],
      });
    }
  }
});

test("타자 장면의 시각은 지금 자세와 화면 빠르기로 고른 값 그대로다", () => {
  // 화면이 느리게 도는 구간은 장면이 그만큼 촘촘해야 한다(이슈 #662: 실제 빠르기 기준으로만 골라 발을 내딛는 구간이 1초에 9장이었다).
  // 느린 화면 배율이나 자세를 바꾸고 장면을 다시 고르지 않았거나, 장면 값을 손으로 고쳤으면 여기서 걸린다(시험은 저장소 맨 위에서 돈다).
  // 스윙 그림을 고를 때 보는 닿는 순간 방망이 자리(CONTACT_BATS)도 같은 검사가 자세와 견준다
  expect(() => execFileSync(process.execPath, ["scripts/atbat/times.mjs", "--check"], { stdio: "pipe" })).not.toThrow();
});
