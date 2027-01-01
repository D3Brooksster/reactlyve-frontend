import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  MailMinus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { adminApi } from '../../services/api';
import type {
  EmailAccount,
  EmailKind,
  EmailReport,
  EmailSearchResult,
  EmailStatus,
} from '../../types/emailReport';
import Button from '../common/Button';

const panel =
  'rounded-2xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-850';
const rule = 'border-t border-neutral-200 dark:border-neutral-700';
const muted = 'text-neutral-600 dark:text-neutral-300';
const positive = 'text-emerald-700 dark:text-emerald-300';
const amber = 'text-amber-800 dark:text-amber-300';
const accent = 'text-primary-700 dark:text-primary-300';
const toggle =
  'flex cursor-pointer list-none items-center gap-2 rounded-xl px-3.5 py-3.5 marker:hidden sm:px-4 [&::-webkit-details-marker]:hidden';
const kinds: Record<EmailKind, string> = {
  reaction_ready: 'Reaction ready',
  getting_started: 'First surprise',
  next_surprise: 'Next surprise',
};
const emailKinds = Object.keys(kinds) as EmailKind[];
const dots: Record<EmailStatus, string> = {
  on: 'bg-emerald-500 dark:bg-emerald-300',
  pending: 'bg-amber-500 dark:bg-amber-300',
  off: 'bg-neutral-500 dark:bg-neutral-400',
  blocked: 'bg-rose-500 dark:bg-rose-400',
  unknown: 'bg-sky-500 dark:bg-sky-300',
};
const statuses = Object.keys(dots) as EmailStatus[];
const inviteLabels = {
  offered: 'Offered',
  dismissed: 'Dismissed',
  checking: 'Checking',
  confirmed: 'Accepted',
  unchanged: 'No change',
  unavailable: 'Unconfirmed',
};
const restrictions = {
  blocked: 'Account blocked',
  all: 'All emails blocked',
  marketing: 'Marketing stopped',
  unavailable: 'Email unavailable',
  provider: 'Blocked by Brevo',
};

function at(value: string | number) {
  const time = new Date(value);
  return !Number.isFinite(time.getTime())
    ? 'Unknown'
    : time.toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
}

type Count = number | null | undefined;

function count(n: Count) {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? (
    n.toLocaleString('en-GB')
  ) : (
    <span title="Unavailable">
      <span aria-hidden>—</span>
      <span className="sr-only">Unavailable</span>
    </span>
  );
}

function sum(numbers: Count[]) {
  if (
    !numbers.every((n): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0)
  )
    return null;
  return numbers.reduce((total, n) => total + n, 0);
}

// Only the server knows that a category has zero attempts. An absent row
// or missing count means the corresponding total is unavailable.
function activity(report: EmailReport) {
  const rows = emailKinds.map(kind => ({
    ...report.deliveries?.find(row => row.kind === kind),
    kind,
  }));
  const total = (key: 'sent' | 'delivered' | 'failed' | 'rejected' | 'uncertain') =>
    sum(rows.map(row => row[key]));
  return {
    rows,
    sent: total('sent'),
    delivered: total('delivered'),
    failed: total('failed'),
    rejected: total('rejected'),
    uncertain: total('uncertain'),
  };
}
type Activity = ReturnType<typeof activity>;

function Metrics({ report, totals }: { report: EmailReport; totals: Activity }) {
  const { sent, delivered, failed, rejected } = totals;
  const issues = sum([failed, rejected]);
  const confirmed = report.statuses?.on;
  const incomplete = report.statuses?.unknown !== 0;
  const tiles = [
    {
      label: 'Reminders on',
      Icon: CheckCircle2,
      color: positive,
      value: (
        <>
          {incomplete && confirmed ? <span aria-label="At least">≥</span> : null}
          {count(incomplete && !confirmed ? null : confirmed)}{' '}
          <span className={'text-sm font-normal tracking-normal ' + muted}>
            of {count(report.total)}
          </span>
        </>
      ),
      hint: (
        <>
          {count(report.alerts)} reaction {report.alerts === 1 ? 'alert' : 'alerts'} on
        </>
      ),
    },
    {
      label: 'Emails sent',
      Icon: Send,
      color: '',
      value: count(sent),
      hint: <>{count(delivered)} delivered</>,
    },
    {
      label: 'Delivery issues',
      Icon: AlertCircle,
      color: issues ? amber : '',
      value: count(issues),
      hint: (
        <>
          {count(failed)} failed · {count(rejected)} rejected
        </>
      ),
    },
    {
      label: 'Unsubscribes',
      Icon: MailMinus,
      color: '',
      value: count(report.unsubscribes?.total),
      hint: 'Last 30 days',
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-4" aria-label="Email totals">
      {tiles.map(({ label, Icon, color, value, hint }, index) => (
        <div
          key={label}
          className={
            'min-w-0 rounded-2xl border px-3 py-3 sm:px-3.5 ' +
            (index === 0
              ? 'border-primary-200 bg-primary-50 dark:border-primary-300/20 dark:bg-primary-500/15'
              : 'border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-850')
          }
        >
          <dt className="flex items-center gap-1.5 text-[13px] font-semibold leading-5">
            <Icon aria-hidden size={16} className={'shrink-0 ' + (color || accent)} />
            {label}
          </dt>
          <dd
            className={'my-1 text-[28px] font-bold leading-8 tracking-tight tabular-nums ' + color}
          >
            {value}
          </dd>
          <dd className={'text-[13px] leading-5 ' + muted}>{hint}</dd>
        </div>
      ))}
    </dl>
  );
}

function AccountDetails({ account }: { account: EmailAccount }) {
  const a = account;
  const consent =
    a.consent === 'verified' ? 'Verified' : a.consent === 'none' ? 'No current consent' : 'Unknown';
  return (
    <details className={'group ' + rule}>
      <summary className={toggle}>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="block font-semibold">{a.name || a.email || 'Account'}</span>
          {a.name && a.email && <span className={muted}>{a.email}</span>}
        </span>
        <span className={'size-2 shrink-0 rounded-full ' + dots[a.status]} aria-hidden />
        <span className="capitalize">{a.status}</span>
        <ChevronDown size={16} aria-hidden className="shrink-0 group-open:rotate-180" />
      </summary>
      <dl className="grid grid-cols-2 gap-3 px-3.5 pb-4 sm:px-4 md:grid-cols-4">
        <div>
          <dt className={muted}>Reminder consent</dt>
          <dd>
            <span>{consent}</span>
            {a.consent === 'verified' && a.grantedAt && (
              <span className="block">{at(a.grantedAt)}</span>
            )}
          </dd>
        </div>
        <div>
          <dt className={muted}>Reaction alerts</dt>
          <dd>
            {a.alertSince ? (
              <>
                <span>On</span>
                <span className="block">{at(a.alertSince)}</span>
              </>
            ) : (
              'Off'
            )}
          </dd>
        </div>
        <div>
          <dt className={muted}>Invitation</dt>
          <dd>
            <span>{a.invitation ? inviteLabels[a.invitation] : 'No invitation'}</span>
            {a.decidedAt && <span className="block">{at(a.decidedAt)}</span>}
          </dd>
        </div>
        <div>
          <dt className={muted}>Last 30 days</dt>
          <dd>
            {count(a.sent)} sent
            <span className="block">{count(a.failures)} failed or rejected</span>
          </dd>
        </div>
        {a.restriction && (
          <div className="col-span-full">
            <dt className="sr-only">Sending restrictions</dt>
            <dd className={amber}>
              <span>{restrictions[a.restriction]}</span>
              {a.stoppedAt && ' · ' + at(a.stoppedAt)}
            </dd>
          </div>
        )}
      </dl>
    </details>
  );
}

type Filter = EmailStatus | 'all';

function Accounts({ report }: { report: EmailReport }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [result, setResult] = useState<EmailSearchResult>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController>();
  const field = useRef<HTMLInputElement>(null);
  const summary = useRef<HTMLParagraphElement>(null);
  const limited = report.limited || result?.limited;
  const unknown = report.statuses?.unknown;
  const pages = result ? Math.ceil(result.total / result.pageSize) : 0;
  const active = !!query.trim() || filter !== 'all';

  useEffect(() => () => request.current?.abort(), []);

  function resetResults() {
    request.current?.abort();
    setResult(undefined);
    setBusy(false);
    setFailed(false);
  }

  function clear() {
    resetResults();
    setQuery('');
    setFilter('all');
    field.current?.focus();
  }

  // Keep the draft and the response in this view only. The form has no
  // named inputs, and only an explicit submission or filter sends a POST.
  async function search(status: Filter, page = 1, paginate = false) {
    resetResults();
    setFilter(status);
    const term = query.trim();
    if (!term && status === 'all') return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    if (paginate) summary.current?.focus();
    try {
      const { data } = await adminApi.searchEmailAccounts(
        { query: term, status, page },
        controller.signal
      );
      if (!controller.signal.aborted) setResult(data);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className={panel} aria-labelledby="subscription-heading">
      <div className="px-3.5 py-3.5 sm:px-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <h2 id="subscription-heading" className="text-base font-bold">
            Account subscriptions
          </h2>
          <span className={muted}>
            {count(report.total)} {report.total === 1 ? 'account' : 'accounts'}
          </span>
        </div>
        <form
          role="search"
          autoComplete="off"
          aria-label="Account subscriptions"
          onSubmit={event => {
            event.preventDefault();
            void search(filter);
          }}
          className="flex gap-2"
        >
          <div className="relative min-w-0 flex-1">
            <input
              ref={field}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={254}
              placeholder="Name or email"
              aria-label="Find an email account"
              value={query}
              onChange={event => {
                resetResults();
                setQuery(event.currentTarget.value);
              }}
              className="h-12 w-full min-w-0 rounded-xl border border-neutral-300 bg-neutral-50 pl-11 pr-2 text-base placeholder:text-neutral-500 sm:text-sm dark:border-neutral-700 dark:bg-neutral-900 dark:placeholder:text-neutral-300"
            />
            <button
              type="submit"
              disabled={!active || busy}
              aria-label="Search"
              title="Search"
              className="absolute inset-y-0 left-0 grid w-11 place-items-center rounded-xl text-primary-700 disabled:text-neutral-500 dark:text-primary-300 dark:disabled:text-neutral-300"
            >
              <Search size={17} aria-hidden />
            </button>
          </div>
          <label className="relative flex h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 font-semibold focus-within:ring-2 focus-within:ring-primary-500 sm:px-6 dark:border-neutral-700 dark:bg-white/5">
            <SlidersHorizontal size={16} aria-hidden />
            <span aria-hidden className="hidden sm:inline">
              Filter
            </span>
            <select
              value={filter}
              aria-label="Filter email accounts"
              onChange={event => void search(event.currentTarget.value as Filter)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            >
              <option value="all">All statuses</option>
              {statuses.map(status => (
                <option key={status} value={status}>
                  {status[0].toUpperCase() + status.slice(1)}
                </option>
              ))}
            </select>
          </label>
        </form>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
          {statuses.map(status => {
            if (status === 'unknown' && unknown === 0 && filter !== 'unknown') return null;
            const selected = filter === status;
            return (
              <button
                key={status}
                type="button"
                aria-label={'Show ' + status + ' accounts'}
                aria-pressed={selected}
                onClick={() => void search(selected ? 'all' : status)}
                className={
                  'flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] transition-colors ' +
                  (selected
                    ? 'bg-primary-100 ring-1 ring-primary-500 dark:bg-primary-500/20 dark:ring-primary-300'
                    : 'bg-neutral-100 hover:bg-neutral-200 dark:bg-white/5 dark:hover:bg-white/10')
                }
              >
                <span className={'size-1.5 shrink-0 rounded-full ' + dots[status]} aria-hidden />
                <strong>{count(report.statuses?.[status])}</strong>
                <span className={muted}>{status}</span>
              </button>
            );
          })}
        </div>
        {(limited || unknown !== 0 || !report.form || !report.privacy) && (
          <p role="status" className={'mt-2 text-[13px] ' + amber}>
            {limited
              ? 'Consent checks paused. Refresh later for a complete count.'
              : 'Some consent or blocklist checks are unavailable. Counts may be incomplete.'}
          </p>
        )}
        {(!!query || filter !== 'all') && (
          <div className="mt-2 flex items-center justify-between gap-3">
            <p ref={summary} tabIndex={-1} role="status" className={muted}>
              {busy ? (
                'Searching…'
              ) : !result ? (
                ''
              ) : result.total === 0 ? (
                'No matching accounts.'
              ) : (
                <>
                  {count(result.total)} {result.total === 1 ? 'match' : 'matches'}
                  {pages > 1 && ' · Page ' + result.page + ' of ' + pages}
                </>
              )}
            </p>
            <Button variant="ghost" size="sm" onClick={clear}>
              Clear
            </Button>
          </div>
        )}
        {failed && (
          <p role="alert" className={amber}>
            Accounts couldn’t be loaded. Try searching again.
          </p>
        )}
      </div>
      {result && (
        <>
          {result.accounts.map(account => (
            <AccountDetails key={account.id} account={account} />
          ))}
          {pages > 1 && (
            <nav aria-label="Email account pages" className={rule + ' flex justify-end gap-2 p-3'}>
              <Button
                variant="outline"
                size="sm"
                disabled={result.page <= 1}
                onClick={() => void search(filter, result.page - 1, true)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={result.page >= pages}
                onClick={() => void search(filter, result.page + 1, true)}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

function ActivityTable({ totals }: { totals: Activity }) {
  return (
    <section className={panel} aria-labelledby="delivery-heading">
      <div className="flex items-baseline justify-between gap-2 px-3.5 py-3.5 sm:px-4">
        <h2 id="delivery-heading" className="text-base font-bold">
          Email activity
        </h2>
        <span className={muted}>Last 30 days</span>
      </div>
      <div className="overflow-x-auto rounded-b-2xl">
        <table
          aria-labelledby="delivery-heading"
          className="w-full text-right text-[12px] tabular-nums min-[380px]:text-[13px] sm:text-sm"
        >
          <thead className={rule + ' bg-neutral-50 dark:bg-white/5 ' + muted}>
            <tr>
              {['Email', 'Sent', 'Delivered', 'Failed', 'Rejected'].map(title => (
                <th
                  key={title}
                  scope="col"
                  className="px-1 py-2.5 font-medium first:pl-3.5 first:text-left last:pr-3.5 sm:px-4"
                >
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {totals.rows.map(row => (
              <tr key={row.kind} className={rule}>
                <th scope="row" className="py-2.5 pl-3.5 text-left font-semibold sm:pl-4">
                  {kinds[row.kind]}
                </th>
                {(['sent', 'delivered', 'failed', 'rejected'] as const).map(key => (
                  <td
                    key={key}
                    className={
                      'px-1 py-2.5 last:pr-3.5 sm:px-4 ' +
                      ((key === 'failed' || key === 'rejected') && row[key]
                        ? 'font-semibold text-rose-700 dark:text-rose-300'
                        : '')
                    }
                  >
                    {count(row[key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totals.uncertain !== 0 && (
        <p role="status" className={rule + ' p-3.5 ' + amber}>
          {totals.uncertain == null ? (
            'Some delivery figures are unavailable.'
          ) : (
            <>
              {count(totals.uncertain)} send attempts have an unknown outcome or are still in
              progress.
            </>
          )}
        </p>
      )}
    </section>
  );
}

function SenderDetails({ report }: { report: EmailReport }) {
  const { provider, form, privacy, unsubscribes } = report;
  return (
    <details className={'group ' + panel}>
      <summary className={toggle}>
        <ShieldCheck size={17} aria-hidden className={'shrink-0 ' + accent} />
        <span className="flex-1 font-semibold">Sender &amp; consent</span>
        <span className={muted}>
          {provider ? <>{count(provider.current.total)} blocked</> : 'Unavailable'}
        </span>
        <ChevronDown size={16} aria-hidden className="shrink-0 group-open:rotate-180" />
      </summary>
      <div className={rule + ' space-y-4 p-3.5 sm:p-4'}>
        <div>
          <h3 className="font-semibold">Brevo sender blocklist</h3>
          {provider ? (
            <>
              <p className={'mt-1 break-words ' + muted}>
                {provider.sender} · Checked {at(provider.asOf)}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                {(
                  [
                    ['Unsubscribed', provider.current.unsubscribedViaEmail],
                    ['Hard bounces', provider.current.hardBounce],
                    ['Complaints', provider.current.complaint],
                    ['Other blocks', provider.current.other],
                  ] as const
                ).map(([title, value]) => (
                  <div key={title}>
                    <dt className={muted}>{title}</dt>
                    <dd className="mt-1 text-lg font-semibold">{count(value)}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p className={'mt-1 ' + amber}>Brevo blocklist unavailable. Refresh to try again.</p>
          )}
        </div>
        <div>
          <h3 className="font-semibold">AcceptThis</h3>
          <p className={'mt-1 ' + muted}>
            {form && privacy
              ? 'AcceptThis form v' + form + ' · Privacy v' + privacy
              : 'Consent versions unavailable.'}
          </p>
          <p className={'mt-1 ' + muted}>
            Reminders need confirmed permission. An invitation response alone doesn’t grant it.
            Missing, expired or withdrawn choices prevent reminders. Reaction alerts have their own
            setting.
          </p>
        </div>
        <div className={'space-y-2 ' + muted}>
          <p>
            Sent counts emails accepted by Brevo. Delivery and failure confirmations can arrive
            later. Rejected emails never reached that stage.
          </p>
          <p>
            Reactlyve recorded {count(unsubscribes?.marketing)} marketing stops and{' '}
            {count(unsubscribes?.alerts)} alert turn-offs in the last 30 days.{' '}
            {unsubscribes?.total == null
              ? 'The overlap couldn’t be checked, so the total is unavailable.'
              : 'The total excludes overlaps.'}{' '}
            Brevo blocks are shown separately.
          </p>
        </div>
      </div>
    </details>
  );
}

export default function EmailCommunications() {
  const [report, setReport] = useState<EmailReport>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void adminApi
      .getEmailReport(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setReport(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [revision]);

  const totals = report && activity(report);
  const enabled = !report?.enabled
    ? 'Sending paused'
    : report.testOnly
      ? 'Test recipients only'
      : report.remindersEnabled
        ? 'Sending enabled'
        : 'Alerts only';
  const live = enabled === 'Sending enabled';
  return (
    <div className="space-y-3.5 text-sm text-neutral-900 dark:text-white">
      <header>
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold tracking-tight sm:text-[26px] sm:leading-8">
            Email communications
          </h1>
          <button
            type="button"
            aria-label="Refresh"
            disabled={!failed && !report}
            className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-2 font-semibold hover:bg-neutral-100 disabled:opacity-60 sm:px-3 dark:border-neutral-700 dark:bg-neutral-850 dark:hover:bg-neutral-800"
            onClick={() => {
              setFailed(false);
              setReport(undefined);
              setRevision(r => r + 1);
            }}
          >
            <RefreshCw
              size={16}
              aria-hidden
              className={!report && !failed ? 'motion-safe:animate-spin' : ''}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
        {report && (
          <p
            role="status"
            className={'mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] ' + muted}
          >
            <span
              className={
                'inline-flex items-center gap-1.5 font-semibold ' + (live ? positive : amber)
              }
            >
              <span
                aria-hidden
                className={'size-2 rounded-full ' + (live ? dots.on : dots.pending)}
              />
              {enabled}
            </span>
            <span aria-hidden>·</span>
            <span>Updated {at(report.asOf)}</span>
          </p>
        )}
      </header>
      {failed ? (
        <p role="alert" className={panel + ' p-5'}>
          Email activity couldn’t be loaded. Refresh to try again.
        </p>
      ) : report && totals ? (
        <>
          <Metrics report={report} totals={totals} />
          <Accounts report={report} />
          <ActivityTable totals={totals} />
          <SenderDetails report={report} />
        </>
      ) : (
        <p className={panel + ' p-5'} role="status">
          Loading email activity…
        </p>
      )}
    </div>
  );
}
