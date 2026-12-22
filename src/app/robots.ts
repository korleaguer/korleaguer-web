import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/share";

/**
 * /robots.txt. 관리자 화면만 막는다. 검색에 넣지 않는 화면(/my, /moves/{id}, /news/{id})은 여기서 막지 않는다:
 * 막으면 검색엔진이 그 화면을 열지 못해 noindex를 읽지 못하고, 다른 곳에 링크가 있으면 주소만 검색에 남을 수 있다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/admin" },
    sitemap: new URL("/sitemap.xml", SITE_URL).href,
  };
}
