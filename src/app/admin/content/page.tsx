import type { Metadata } from "next";
import Form from "next/form";
import { notFound } from "next/navigation";
import PageSuspense from "@/components/PageSuspense";
import { readArticles, type ArticleFilter } from "@/lib/adminContent";
import StateNotice, { stateActionClass } from "@/components/StateNotice";
import ReloadButton from "@/components/ReloadButton";
import ArticleBrowser from "@/components/admin/content/ArticleBrowser";
import ContentTabs from "@/components/admin/content/ContentTabs";
import { fieldClass } from "@/components/admin/content/fields";

export const metadata: Metadata = { title: "기사·번역 관리" };

/**
 * 관리자 기사 관리(korleaguer-server#534). 잘못 들어온 기사를 숨기고, AI 요약을 다시 만들고, 잘못 붙은 거론 구단을 지운다.
 * 거르기는 주소(?subject=&publisher=&givenUp=1&hidden=1)에 두어 새로 고쳐도 남는다.
 */
export default function AdminContentPage({ searchParams }: PageProps<"/admin/content">) {
  return (
    <>
      <h1 className="text-display">기사·번역</h1>
      <ContentTabs />
      <PageSuspense fallback={<Placeholder />}>
        <Articles searchParams={searchParams} />
      </PageSuspense>
    </>
  );
}

async function Articles({ searchParams }: Pick<PageProps<"/admin/content">, "searchParams">) {
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
  const filter: ArticleFilter = {
    subject: one(params.subject),
    publisher: one(params.publisher),
    givenUp: params.givenUp === "1",
    hidden: params.hidden === "1",
  };
  const result = await readArticles(filter);
  if (result.state === "denied") notFound();

  return (
    <>
      {result.state === "ok" ? (
        <>
          <Form action="/admin/content" className="card mt-3 flex flex-wrap items-end gap-3 px-4 py-3">
            <label className="flex min-w-0 flex-col gap-1 text-meta text-muted">
              선수
              <select name="subject" defaultValue={filter.subject ?? ""} className={fieldClass}>
                <option value="">모두</option>
                {result.data.subjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-meta text-muted">
              언론사
              <select name="publisher" defaultValue={filter.publisher ?? ""} className={fieldClass}>
                <option value="">모두</option>
                {result.data.publishers.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="flex h-11 items-center gap-2 text-body">
              <input type="checkbox" name="givenUp" value="1" defaultChecked={filter.givenUp} className="size-5 accent-accent" />
              요약 포기만
            </label>
            <label className="flex h-11 items-center gap-2 text-body">
              <input type="checkbox" name="hidden" value="1" defaultChecked={filter.hidden} className="size-5 accent-accent" />
              숨긴 기사만
            </label>
            <button type="submit" className={stateActionClass}>
              거르기
            </button>
          </Form>
          <div className="mt-4">
            <ArticleBrowser key={JSON.stringify(filter)} initial={result.data} filter={filter} />
          </div>
        </>
      ) : (
        <div className="mt-4">
          <StateNotice emoji="⚠️" title="기사를 불러오지 못했습니다" alert action={<ReloadButton />} />
        </div>
      )}
    </>
  );
}

/** 받는 동안 자리만 잡아 두는 회색 칸 */
function Placeholder() {
  return <div aria-hidden className="card mt-3 h-64 bg-surface-2" />;
}
