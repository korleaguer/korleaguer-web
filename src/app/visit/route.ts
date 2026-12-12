import { cookies } from "next/headers";
import { nextVisit, parseVisit, serializeVisit, VISIT_COOKIE, VISIT_MAX_AGE } from "@/lib/visit";

// 마지막 방문 시각 남기기(lib/visit.ts). 브라우저(VisitMarker)가 화면을 열 때 부른다. 기기 시계가 아니라 서버 시계로 써서,
// 화면을 그릴 때 읽는 기준(visitSince)과 같은 시계가 된다. 본문은 없다
export async function POST() {
  const store = await cookies();
  const raw = store.get(VISIT_COOKIE)?.value;
  const next = serializeVisit(nextVisit(parseVisit(raw), Math.floor(Date.now() / 1000)));
  if (next !== raw) {
    store.set(VISIT_COOKIE, next, {
      path: "/",
      maxAge: VISIT_MAX_AGE,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
