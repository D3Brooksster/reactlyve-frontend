import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import Button from '../components/common/Button';
import PolicyNavigation from '../components/common/PolicyNavigation';
import EmailMeasurement from '../components/common/EmailMeasurement';
import { ACCEPTTHIS_PREFERENCES_URL } from '../components/constants/acceptThis';
import MainLayout from '../layouts/MainLayout';
import {
  loadPolicy,
  policySource,
  policyTitles,
  policyVersion,
  type PolicyKind,
  type PolicyResult,
} from '../utils/policies';

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export default function Policy({ kind }: { kind: PolicyKind }) {
  const { search } = useLocation();
  const version = policyVersion(search);
  return (
    <MainLayout>
      <div className="mx-auto max-w-3xl px-5 pt-6 sm:px-8 sm:pt-10">
        <PolicyNavigation placement="reader" />
      </div>
      <PolicyArticle key={`${kind}:${version}`} kind={kind} version={version} />
    </MainLayout>
  );
}

function PolicyArticle({
  kind,
  version,
}: {
  kind: PolicyKind;
  version: number | null | undefined;
}) {
  const [result, setResult] = useState<PolicyResult>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (version === null) return;
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(() => controller.abort(), 10000);
    void loadPolicy(kind, controller.signal, version).then(next => {
      window.clearTimeout(timer);
      if (active) setResult(next);
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [kind, version, attempt]);

  const publication = result?.publication;
  return (
    <article className="policy" aria-labelledby="policy-title">
      <header className="mb-8 border-b border-neutral-200 pb-6 dark:border-neutral-700">
        <h1 id="policy-title" className="tracking-tight text-balance">
          {policyTitles[kind]}
        </h1>
        {publication && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <span className="font-bold">Version {publication.version}</span>
            <time dateTime={publication.publishedAt}>
              Published {dateFormat.format(new Date(publication.publishedAt))}
            </time>
          </div>
        )}
        {kind === 'privacy' && (
          <aside
            id="privacy-requests"
            aria-labelledby="privacy-requests-title"
            tabIndex={-1}
            className="scroll-mt-6"
          >
            <h2 id="privacy-requests-title">Privacy requests</h2>
            <p>
              Ask to see, correct or delete your data, or withdraw contact permissions. You can do
              this without signing in to Reactlyve. In the preference centre, you’ll verify your
              email address with a one-time link.
            </p>
            <a
              href={ACCEPTTHIS_PREFERENCES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold"
            >
              Open the AcceptThis preference centre
              <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>{' '}
            or email <a href="mailto:support@reactlyve.com">support@reactlyve.com</a>.
            <EmailMeasurement />
          </aside>
        )}
      </header>

      {version === null ? (
        <p role="alert">
          This policy link is invalid. Check the link or email{' '}
          <a href="mailto:support@reactlyve.com">support@reactlyve.com</a> for the requested
          version.
        </p>
      ) : !result ? (
        <p role="status">
          {version ? `Loading version ${version}…` : 'Loading the latest version…'}
        </p>
      ) : (
        result.status !== 'current' && (
          <div className="card mb-6">
            <p role="alert">
              {result.status === 'cached'
                ? 'We couldn’t check for updates. This is a recent copy and may be out of date.'
                : version
                  ? `We couldn’t load version ${version}. If you’re reviewing an agreement, return to the form and check the requested version before agreeing.`
                  : result.status === 'missing'
                    ? 'This policy is currently unpublished.'
                    : 'We couldn’t load this policy.'}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <Button
                size="sm"
                onClick={() => {
                  setResult(undefined);
                  setAttempt(n => n + 1);
                }}
              >
                Try again
              </Button>
              <a
                href={policySource(kind, version)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold"
              >
                View {version ? `version ${version}` : 'the latest version'} on AcceptThis
                <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              <a href="mailto:support@reactlyve.com">Email support</a>
            </div>
          </div>
        )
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
