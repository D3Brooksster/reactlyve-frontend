import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bell, CheckCircle2, MailMinus, RefreshCw, Search, Send } from 'lucide-react';
import { adminApi } from '../../services/api';
import type { ConsentReport, EmailAccount, EmailKind, EmailReport } from '../../types/emailReport';
import type { User } from '../../types/user';
import Button from '../common/Button';
import Input from '../common/Input';

const muted = 'text-sm text-neutral-600 dark:text-neutral-300';
const panel =
  'rounded-2xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-850';
const label = 'text-xs font-semibold text-neutral-600 dark:text-neutral-300';
const divider = 'border-t border-neutral-200 dark:border-neutral-700';
const kinds: Record<EmailKind, string> = {
  reaction_ready: 'Reaction ready',
  getting_started: 'First surprise',
  next_surprise: 'Next surprise',
};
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
};
const at = (value: string | number) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
const canCheck = (a: EmailAccount) =>
  a.restriction !== 'blocked' && a.restriction !== 'unavailable';
const pageSize = 10;
type Decisions = ConsentReport['decisions'];

function Activity({ report }: { report: EmailReport }) {
  const { provider, deliveries } = report;
  const unconfirmed = deliveries.reduce((sum, d) => sum + d.uncertain, 0);
  return (
    <section className={panel} aria-labelledby="delivery-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-4 sm:px-6">
        <h2 id="delivery-heading" className="text-lg font-bold">
          Email activity
        </h2>
        <span className={muted}>Last 30 days</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-sm tabular-nums">
          <thead className="bg-neutral-50 dark:bg-neutral-900">
            <tr>
              {['Email', 'Sent', 'Delivered', 'Failed', 'Rejected'].map(title => (
                <th
                  key={title}
                  className="px-3 py-3 first:pl-4 first:text-left last:pr-4 sm:first:pl-6 sm:last:pr-6"
                  scope="col"
                >
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(Object.keys(kinds) as EmailKind[]).map(kind => {
              const row = deliveries.find(d => d.kind === kind);
              return (
                <tr key={kind} className={divider}>
                  <th className="py-3 pl-4 text-left font-medium sm:pl-6" scope="row">
                    {kinds[kind]}
                  </th>
                  {[row?.sent, row?.delivered, row?.failed, row?.rejected].map((count, i) => (
                    <td key={i} className="px-3 py-3 last:pr-4 sm:last:pr-6">
                      {count ?? 0}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className={`${muted} ${divider} space-y-1 px-4 py-4 sm:px-6`}>
        <p>
          Sent counts emails accepted by Brevo. Delivery and failure confirmations can arrive later.
          Rejected emails never reached that stage.
        </p>
        {unconfirmed > 0 && (
          <p>{unconfirmed} send attempts have an unknown outcome or are still in progress.</p>
        )}
        <p>
          Unsubscribes include {report.unsubscribes.marketing} marketing stops and{' '}
          {report.unsubscribes.alerts} alert turn-offs recorded by Reactlyve.
        </p>
      </div>
      <div className={`${divider} px-4 py-4 sm:px-6`}>
        <h3 className="font-semibold">Brevo sender blocklist</h3>
        {provider ? (
          <>
            <p className={`${muted} mt-1 break-words`}>
              {provider.sender} · {provider.current.total} currently blocked
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Unsubscribed', provider.current.unsubscribedViaEmail],
                ['Hard bounces', provider.current.hardBounce],
                ['Complaints', provider.current.complaint],
                ['Other blocks', provider.current.other],
              ].map(([title, count]) => (
                <div key={title}>
                  <dt className={label}>{title}</dt>
                  <dd className="mt-1 text-lg font-semibold">{count}</dd>
                </div>
              ))}
            </dl>
            <p className={`${muted} mt-3`}>
              Checked {at(provider.asOf)}. These blocks can overlap with Reactlyve opt-outs and are
              counted separately.
            </p>
          </>
        ) : (
          <p className={`${muted} mt-1`}>Brevo blocklist unavailable. Refresh to try again.</p>
        )}
      </div>
    </section>
  );
}

function Accounts({
  report,
  users,
  decisions,
  checking,
  limited,
  onCheck,
}: {
  report: EmailReport;
  users: User[];
  decisions: Decisions;
  checking: boolean;
  limited: boolean;
  onCheck: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const directory = new Map(users.map(user => [user.id, user]));
  const query = search.trim().toLowerCase();
  const rows = report.accounts.filter(account => {
    const user = directory.get(account.id);
    if (
      query &&
      ![user?.name, user?.email, account.id].some(value => value?.toLowerCase().includes(query))
    )
      return false;
    if (filter === 'verified') return decisions[account.id]?.consent === 'verified';
    if (filter === 'alerts') return !!account.alertSince;
    if (filter === 'stopped')
      return (
        !!account.stoppedAt || ['blocked', 'all', 'marketing'].includes(account.restriction ?? '')
      );
    if (filter === 'failed') return account.failures > 0;
    return true;
  });
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const current = Math.min(page, lastPage);
  const visible = rows.slice(current * pageSize, (current + 1) * pageSize);
  const unchecked = visible.filter(a => canCheck(a) && !decisions[a.id]).map(a => a.id);
  return (
    <section className={panel} aria-labelledby="subscription-heading">
      <div className="space-y-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="subscription-heading" className="text-lg font-bold">
            Account subscriptions
          </h2>
          {!!unchecked.length && !limited && (
            <Button
              variant="outline"
              size="sm"
              isLoading={checking}
              onClick={() => onCheck(unchecked)}
            >
              Check this page
            </Button>
          )}
        </div>
        <p className={muted}>
          Reaction alerts are separate from reminder consent. AcceptThis can report no current
          consent for a missing, withdrawn, expired or outdated choice. A local stop still prevents
          sending.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1">
            <Input
              type="search"
              aria-label="Find an email account"
              placeholder="Search by name or email"
              value={search}
              leftIcon={<Search size={16} aria-hidden />}
              onChange={e => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <select
            aria-label="Filter email accounts"
            value={filter}
            onChange={e => {
              setFilter(e.target.value);
              setPage(0);
            }}
            className="min-h-11 rounded-xl border border-neutral-300 bg-white pl-3 pr-9 text-sm dark:border-neutral-600 dark:bg-neutral-900"
          >
            <option value="all">All accounts</option>
            <option value="verified">Verified consent</option>
            <option value="alerts">Alerts on</option>
            <option value="stopped">Stopped or blocked</option>
            <option value="failed">Delivery issues</option>
          </select>
        </div>
      </div>
      <div
        className={`${label} hidden gap-3 bg-neutral-50 px-6 py-3 lg:grid lg:grid-cols-[2fr_1.35fr_1fr_1fr_1fr] dark:bg-neutral-900`}
        aria-hidden
      >
        <span>Account</span>
        <span>Reminder consent</span>
        <span>Reaction alerts</span>
        <span>Invitation</span>
        <span>Last 30 days</span>
      </div>
      {!visible.length && (
        <p role="status" className={`${muted} p-6 text-center`}>
          No matching accounts.
        </p>
      )}
      <ul>
        {visible.map(a => {
          const user = directory.get(a.id);
          const decision = decisions[a.id];
          const verified = decision?.consent === 'verified';
          const state = !canCheck(a)
            ? 'Unavailable'
            : verified
              ? 'Verified'
              : decision?.consent === 'none'
                ? 'No current consent'
                : decision
                  ? 'Unknown'
                  : checking
                    ? 'Checking…'
                    : 'Not checked';
          return (
            <li
              key={a.id}
              className={`${divider} grid grid-cols-2 items-start gap-3 p-4 text-sm sm:px-6 lg:grid-cols-[2fr_1.35fr_1fr_1fr_1fr]`}
            >
              <div className="col-span-2 min-w-0 break-words lg:col-span-1">
                <p className="font-semibold">{user?.name || 'Account'}</p>
                <p className={muted}>{user?.email || a.id}</p>
                {a.restriction && (
                  <p className="mt-1 font-medium text-amber-800 dark:text-amber-300">
                    {restrictions[a.restriction]}
                    {a.stoppedAt && ` · ${at(a.stoppedAt)}`}
                  </p>
                )}
              </div>
              <div>
                <span className={`${label} block lg:sr-only`}>Reminder consent</span>
                <span
                  className={verified ? 'font-semibold text-green-700 dark:text-green-300' : ''}
                >
                  {state}
                </span>
                {verified && decision.grantedAt && (
                  <p className={muted}>{at(decision.grantedAt)}</p>
                )}
              </div>
              <div>
                <span className={`${label} block lg:sr-only`}>Reaction alerts</span>
                {a.alertSince ? (
                  <>
                    <span className="font-semibold text-green-700 dark:text-green-300">On</span>
                    <p className={muted}>{at(a.alertSince)}</p>
                  </>
                ) : (
                  'Off'
                )}
              </div>
              <div>
                <span className={`${label} block lg:sr-only`}>Invitation</span>
                {a.invitation ? inviteLabels[a.invitation] : '—'}
                {a.decidedAt && <p className={muted}>{at(a.decidedAt)}</p>}
              </div>
              <div>
                <span className={`${label} block lg:sr-only`}>Last 30 days</span>
                {a.sent} sent<p className={muted}>{a.failures} failed or rejected</p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className={`${divider} flex flex-wrap items-center justify-between gap-2 p-4 sm:px-6`}>
        <p className={muted}>
          {rows.length} {rows.length === 1 ? 'account' : 'accounts'}
          {lastPage > 0 && ` · Page ${current + 1} of ${lastPage + 1}`}
        </p>
        {lastPage > 0 && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!current}
              onClick={() => setPage(current - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={current === lastPage}
              onClick={() => setPage(current + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

export default function EmailCommunications({ users }: { users: User[] }) {
  const [report, setReport] = useState<EmailReport>();
  const [decisions, setDecisions] = useState<Decisions>({});
  const [limited, setLimited] = useState(false);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController>();

  async function check(ids: string[], signal: AbortSignal) {
    if (signal.aborted || !ids.length) return;
    setChecking(true);
    try {
      const { data } = await adminApi.getEmailConsent(ids, signal);
      if (signal.aborted) return;
      setLimited(data.limited);
      const results = Object.fromEntries(
        ids.map(id => [id, data.decisions[id] ?? { consent: 'unknown', grantedAt: null }])
      );
      setDecisions(previous => ({ ...previous, ...results }));
      if (Object.values(results).some(d => d.consent === 'unknown')) setConsentError(true);
    } catch {
      if (!signal.aborted) setConsentError(true);
    } finally {
      if (!signal.aborted) setChecking(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    setFailed(false);
    setConsentError(false);
    setLimited(false);
    setChecking(false);
    setReport(undefined);
    setDecisions({});
    void adminApi
      .getEmailReport(controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setReport(data);
        if (data.form && data.privacy) {
          void check(
            data.accounts
              .filter(canCheck)
              .slice(0, pageSize)
              .map(a => a.id),
            controller.signal
          );
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [revision]);

  const enabled = report?.testOnly
    ? 'Test recipients only'
    : !report?.enabled
      ? 'Sending paused'
      : report.remindersEnabled
        ? 'Sending enabled'
        : 'Alerts only';
  const counts = report?.deliveries ?? [];
  const decisionsList = Object.values(decisions);
  const verified = decisionsList.filter(d => d.consent === 'verified').length;
  const known = decisionsList.filter(d => d.consent !== 'unknown').length;
  const stats = report
    ? [
        {
          label: 'Reminder consent',
          value: known || !report.accounts.length ? verified : '—',
          hint: checking ? 'Checking…' : `${known} of ${report.accounts.length} checked`,
          Icon: CheckCircle2,
        },
        {
          label: 'Reaction alerts',
          value: report.accounts.filter(a => a.alertSince).length,
          hint: 'Opted in',
          Icon: Bell,
        },
        {
          label: 'Emails sent',
          value: counts.reduce((n, d) => n + d.sent, 0),
          hint: 'Last 30 days',
          Icon: Send,
        },
        {
          label: 'Delivery issues',
          value: counts.reduce((n, d) => n + d.failed + d.rejected, 0),
          hint: 'Last 30 days',
          Icon: AlertCircle,
        },
        {
          label: 'Unsubscribes',
          value: report.unsubscribes.marketing + report.unsubscribes.alerts,
          hint: 'Last 30 days',
          Icon: MailMinus,
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-white">
          Email communications
        </h1>
        <Button
          size="sm"
          variant="outline"
          disabled={!failed && !report}
          leftIcon={<RefreshCw size={15} aria-hidden />}
          onClick={() => setRevision(r => r + 1)}
        >
          Refresh
        </Button>
      </div>
      {failed ? (
        <p role="alert" className={`${panel} p-6`}>
          Email activity couldn’t be loaded. Refresh to try again.
        </p>
      ) : !report ? (
        <p className={`${panel} p-6`} role="status">
          Loading email activity…
        </p>
      ) : (
        <>
          <div className={`${muted} flex flex-wrap items-center gap-x-4 gap-y-2`}>
            <span className="inline-flex items-center gap-2 font-semibold">
              <span
                aria-hidden
                className={`size-2 rounded-full ${report.enabled && !report.testOnly ? 'bg-green-600' : 'bg-amber-500'}`}
              />
              {enabled}
            </span>
            {report.form && report.privacy && (
              <span>
                AcceptThis form v{report.form} · Privacy v{report.privacy}
              </span>
            )}
            <span>Updated {at(report.asOf)}</span>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" aria-live="polite">
            {stats.map(({ label: title, value, hint, Icon }) => (
              <div key={title} className={`${panel} p-4`}>
                <dt className={`${label} flex items-center gap-2`}>
                  <Icon
                    size={16}
                    aria-hidden
                    className="shrink-0 text-primary-600 dark:text-primary-300"
                  />
                  {title}
                </dt>
                <dd className="mt-3 text-3xl font-bold tabular-nums">{value}</dd>
                <dd className={`${muted} mt-1`}>{hint}</dd>
              </div>
            ))}
          </dl>
          {(limited || consentError || !report.form) && (
            <p
              className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"
              role="status"
            >
              {limited
                ? 'Consent checks paused to reserve capacity for sign-ins and sending. Refresh later.'
                : 'Some consent checks are unavailable. Unknown choices never authorise sending.'}
            </p>
          )}
          <Accounts
            report={report}
            users={users}
            decisions={decisions}
            checking={checking}
            limited={limited || !report.form}
            onCheck={ids => {
              if (request.current) void check(ids, request.current.signal);
            }}
          />
          <Activity report={report} />
        </>
      )}
    </div>
  );
}
