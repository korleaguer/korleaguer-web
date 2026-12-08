import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageSuspense from "@/components/PageSuspense";
import { readBlockedHosts } from "@/lib/adminContent";
import StateNotice from "@/components/StateNotice";
import ReloadButton from "@/components/ReloadButton";
import BlockedHosts from "@/components/admin/content/BlockedHosts";
import ContentTabs from "@/components/admin/content/ContentTabs";

export const metadata: Metadata = { title: "막은 사이트 관리" };

/** 관리자 막은 사이트 관리(korleaguer-server#534). 기사 페이지를 읽지 않을 사이트를 더하고 뺀다 */
export default function AdminBlockedHostsPage() {
  return (
    <>
      <h1 className="text-display">기사·번역</h1>
      <ContentTabs />
      <PageSuspense fallback={<Placeholder />}>
        <Hosts />
      </PageSuspense>
    </>
  );
}

async function Hosts() {
  const result = await readBlockedHosts();
  if (result.state === "denied") notFound();
  return (
    <>
      {result.state === "ok" ? (
        <BlockedHosts initial={result.data.hosts} />
      ) : (
        <div className="mt-4">
          <StateNotice emoji="⚠️" title="막은 사이트를 불러오지 못했습니다" alert action={<ReloadButton />} />
        </div>
      )}
    </>
  );
}

/** 받는 동안 자리만 잡아 두는 회색 칸 */
function Placeholder() {
  return <div aria-hidden className="card mt-3 h-64 bg-surface-2" />;
}
