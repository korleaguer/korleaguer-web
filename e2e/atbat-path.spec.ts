import { expect, test } from "@playwright/test";
import { carryOf, fenceAt, hitPath, type ReplayAtBat } from "../src/lib/atbat";

// 타구 길 계산(src/lib/atbat.ts, 화면 없이 계산만 본다).
// MLB의 타구 자리는 공이 떨어진 곳이 아니라 야수가 처음 잡은 곳이고, 비거리는 처음 땅에 닿은(또는 뜬 채 잡힌) 곳까지다.
// 둘을 같은 자리로 그리면 40m 날아가 73m 지점에서 잡힌 안타가 73m 날아간 것처럼 보인다(이슈 #650 2차 리뷰)

type Ball = { x: number; y: number; launchAngle: number | null; distanceM: number | null; homeRun?: boolean; out?: boolean };

function atBat(ball: Ball): ReplayAtBat {
  return {
    play: { launchAngle: ball.launchAngle, distanceM: ball.distanceM, eventType: ball.homeRun ? "home_run" : ball.out ? "field_out" : "single" },
    track: { hitSpot: { x: ball.x, y: ball.y } },
    pitches: [],
    ended: true,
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
