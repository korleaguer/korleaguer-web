import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { readAccount } from "@/lib/account";
import AdminNav from "@/components/admin/AdminNav";

// 관리자 화면(korleaguer-server#526). 메뉴·앱 탭에는 넣지 않고, 검색엔진에도 올리지 않는다.
// 관리자가 아니면 proxy가 먼저 404로 돌리고(src/proxy.ts), 여기서 한 번 더 막고, api가 관리자 주소마다 다시 막는다.
export const metadata: Metadata = {
  title: "관리자",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  // 로그인 상태(세션 쿠키)를 읽어 요청마다 다른 화면이라 Suspense 안에서 그린다(cacheComponents)
  return (
    <Suspense fallback={null}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  const account = await readAccount();
  if (account.state !== "in" || !account.admin) notFound();
  return (
    <div className="lg:grid lg:grid-cols-[11rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <AdminNav />
      <div className="mt-4 min-w-0 lg:mt-0">{children}</div>
    </div>
  );
}
