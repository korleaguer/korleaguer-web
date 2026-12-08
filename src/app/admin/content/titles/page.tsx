import type { Metadata } from "next";
import Form from "next/form";
import { notFound } from "next/navigation";
import PageSuspense from "@/components/PageSuspense";
import { MAX_QUERY, readTitles } from "@/lib/adminContent";
import StateNotice, { stateActionClass } from "@/components/StateNotice";
import ReloadButton from "@/components/ReloadButton";
import ContentTabs from "@/components/admin/content/ContentTabs";
import HighlightTitles from "@/components/admin/content/HighlightTitles";
import { fieldClass } from "@/components/admin/content/fields";

export const metadata: Metadata = { title: "하이라이트 번역 관리" };

/** 관리자 하이라이트 제목 번역 관리(korleaguer-server#534). 영어 제목이나 번역의 글자로 찾고 고친다(?q=) */
export default function AdminTitlesPage({ searchParams }: PageProps<"/admin/content/titles">) {
  return (
    <>
      <h1 className="text-display">기사·번역</h1>
      <ContentTabs />
      <PageSuspense fallback={<Placeholder />}>
        <Titles searchParams={searchParams} />
      </PageSuspense>
    </>
  );
}

async function Titles({ searchParams }: Pick<PageProps<"/admin/content/titles">, "searchParams">) {
  const params = await searchParams;
  const q = typeof params.q === "string" && params.q.trim() !== "" ? params.q.trim().slice(0, MAX_QUERY) : null;
  const result = await readTitles(q);
  if (result.state === "denied") notFound();
  return (
    <>
      <Form action="/admin/content/titles" className="card mt-3 flex items-end gap-3 px-4 py-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-meta text-muted">
          찾기
          <input
            type="search"
            name="q"
            defaultValue={q ?? ""}
            maxLength={MAX_QUERY}
            placeholder="영어 제목이나 번역의 글자"
            className={fieldClass}
          />
        </label>
        <button type="submit" className={stateActionClass}>
          찾기
        </button>
      </Form>
      {result.state === "ok" ? (
        <HighlightTitles key={q ?? ""} initial={result.data} q={q} />
      ) : (
        <div className="mt-4">
          <StateNotice emoji="⚠️" title="번역을 불러오지 못했습니다" alert action={<ReloadButton />} />
        </div>
      )}
    </>
  );
}

/** 받는 동안 자리만 잡아 두는 회색 칸 */
function Placeholder() {
  return <div aria-hidden className="card mt-3 h-64 bg-surface-2" />;
}
