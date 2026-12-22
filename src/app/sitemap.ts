import type { MetadataRoute } from "next";
import { getPlayers } from "@/lib/api";
import { SITE_URL } from "@/lib/share";

/**
 * 검색에 넣을 화면. 새 화면을 만들면 여기에 더하고 그 화면에 대표 주소(lib/share.ts canonicalMeta)를 단다.
 * noindex를 단 화면(/my, /moves/{id}, /news/{id})과 첫 선수 페이지로 옮겨 가기만 하는 /players는 넣지 않는다.
 */
const PAGES = ["/", "/news", "/videos", "/records", "/moves", "/privacy"];

/**
 * /sitemap.xml. 선수 페이지는 선수 목록(api)에서 만든다. 목록을 못 받으면 선수 페이지만 빼고 준다.
 * 고친 때(lastmod)는 넣지 않는다: 화면마다 정확한 때를 모르고, 틀린 값이 이어지면 검색엔진이 믿지 않는다.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const players = await getPlayers();
  const paths = [...PAGES, ...(players.ok ? players.data.map((p) => `/players/${p.id}`) : [])];
  return paths.map((path) => ({ url: new URL(path, SITE_URL).href }));
}
