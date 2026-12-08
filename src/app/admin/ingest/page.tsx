import type { Metadata } from "next";

// 자리만 둔 관리자 화면. 내용은 뒤 작업이 채운다(작업 폴더 plan/handoffs-2026-12-08). 메뉴는 components/admin/AdminNav.tsx
export const metadata: Metadata = { title: "수집·데이터 관리" };

export default function AdminIngestPage() {
  return (
    <>
      <h1 className="text-display">수집·데이터</h1>
      <p className="card mt-4 px-4 py-5 text-body text-muted">아직 만들지 않은 화면이에요.</p>
    </>
  );
}
