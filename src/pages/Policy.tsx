import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import Button from '../components/common/Button';
import MainLayout from '../layouts/MainLayout';
import { loadPolicy, policyTitles, type PolicyKind, type PolicyResult } from '../utils/policies';

const publisher = 'https://api.acceptthis.co.uk/p/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb';
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export default function Policy({ kind }: { kind: PolicyKind }) {
  return (
    <MainLayout>
      <PolicyArticle key={kind} kind={kind} />
    </MainLayout>
  );
}

function PolicyArticle({ kind }: { kind: PolicyKind }) {
  const [result, setResult] = useState<PolicyResult>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(() => controller.abort(), 10000);
    void loadPolicy(kind, controller.signal).then(next => {
      window.clearTimeout(timer);
      if (active) setResult(next);
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [kind, attempt]);

  const publication = result?.publication;
  return (
    <article className="policy" aria-labelledby="policy-title">
      <header className="mb-8 border-b border-neutral-200 pb-6 dark:border-neutral-700">
        <h1 id="policy-title" className="tracking-tight text-balance">
          {policyTitles[kind]}
        </h1>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          {publication && (
            <>
              <span className="font-bold">Version {publication.version}</span>
              {publication.publishedAt && (
                <time dateTime={publication.publishedAt}>
                  Published {dateFormat.format(new Date(publication.publishedAt))}
                </time>
              )}
            </>
          )}
          <a
            href={`${publisher}/${kind}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold"
          >
            View on AcceptThis <ExternalLink className="size-4" aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      </header>

      {!result && <p role="status">Loading the latest version…</p>}
      {result && result.status !== 'current' && (
        <div className="card mb-6">
          <p role="alert">
            {result.status === 'cached'
              ? 'We couldn’t check for updates. This is a recent copy and may be out of date.'
              : result.status === 'missing'
                ? 'This policy is currently unpublished.'
                : 'We couldn’t load this policy. Try again or open it on AcceptThis.'}
          </p>
          <Button
            size="sm"
            onClick={() => {
              setResult(undefined);
              setAttempt(n => n + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {publication && (
        <div
          className="space-y-4 [&_blockquote]:border-l-2 [&_blockquote]:border-primary-400 [&_blockquote]:pl-4 [&_dd]:ml-5 [&_dt]:font-bold [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-bold [&_h4]:font-bold [&_li]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_pre]:overflow-auto [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-6"
          dangerouslySetInnerHTML={{ __html: publication.html }}
        />
      )}
    </article>
  );
}
