// 화면 시험(Playwright)용 가짜 api 서버. 녹화해 둔 운영 api 응답(e2e/api-recording.json)을 그대로 돌려준다.
// - 재생(기본): `node e2e/mock-api.mjs` → PORT(기본 18555)에서 듣는다. 같은 경로·쿼리가 없으면 경로만 같은 응답을 준다
//   (날짜·시각이 들어간 쿼리는 실행할 때마다 달라서). 그래도 없으면 404.
// - 녹화: `RECORD_FROM=http://localhost:18234 node e2e/mock-api.mjs` → 받은 요청을 그 api로 넘기고 응답을 녹화 파일에 더한다.
//   운영 api는 밖으로 열려 있지 않아 ssh 터널로 연다(README '화면 시험'). 로그인 쿠키는 넘기지 않는다(공개 화면 데이터만 담는다).
// - 뉴스 목록(/api/news와 그 둘째 쪽)은 이야기 이름(story)과 날짜(day)가 생기기 전 기사라, 둘을 손으로 붙이고 쪽을 하루 단위로 나눴다(이슈 #698).
// - 사진(/api/photos/*)은 녹화하지 않고 1×1 빈 PNG를 준다.
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FILE = fileURLToPath(new URL("./api-recording.json", import.meta.url));
const PORT = Number(process.env.PORT ?? 18555);
const RECORD_FROM = process.env.RECORD_FROM;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

/** "경로?쿼리" → { status, body } */
const recording = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
const save = () => {
  const sorted = Object.fromEntries(Object.entries(recording).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(FILE, `${JSON.stringify(sorted, null, 1)}\n`);
};

const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(body === undefined ? "" : JSON.stringify(body));
};

createServer(async (req, res) => {
  const url = new URL(req.url, "http://mock");
  const key = url.pathname + url.search;
  if (url.pathname.startsWith("/api/photos/")) {
    res.writeHead(200, { "content-type": "image/png" });
    res.end(req.method === "HEAD" ? undefined : PNG);
    return;
  }
  if (RECORD_FROM) {
    let up;
    try {
      up = await fetch(new URL(key, RECORD_FROM), { method: req.method });
    } catch (e) {
      // 터널이 끊겼다(api 컨테이너 주소는 배포마다 바뀐다). 녹화하지 않고 알린다
      send(res, 502, { message: `녹화할 api에 닿지 못함: ${e}` });
      return;
    }
    if (req.method !== "GET") {
      send(res, up.status);
      return;
    }
    const text = await up.text();
    let body;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      body = undefined;
    }
    recording[key] = { status: up.status, body };
    save();
    send(res, up.status, body);
    return;
  }
  const hit = recording[key] ?? Object.entries(recording).find(([k]) => k.split("?")[0] === url.pathname)?.[1];
  if (!hit) {
    send(res, 404, { message: `녹화에 없는 요청: ${key}` });
    return;
  }
  // 뉴스 목록은 거르지 않고 같은 목록을 주되, 고른 선수는 돌려준다(없으면 웹이 모르는 선수로 본다)
  const player = url.pathname === "/api/news" ? url.searchParams.get("player") : null;
  const body = player === null ? hit.body : { ...hit.body, player };
  if (req.method === "HEAD") send(res, hit.status);
  else send(res, hit.status, body);
}).listen(PORT, () => console.log(`mock api ${RECORD_FROM ? "녹화" : "재생"} :${PORT}`));
