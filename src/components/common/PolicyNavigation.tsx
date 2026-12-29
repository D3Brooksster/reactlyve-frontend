import { useState } from 'react';
import { SlidersHorizontal, ShieldCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { policyPath, policyTitles, policyVersion, type PolicyKind } from '../../utils/policyLinks';

const documents = Object.keys(policyTitles) as PolicyKind[];

export default function PolicyNavigation({
  placement,
}: {
  placement: 'reader' | 'footer' | 'profile';
}) {
  const { pathname, search } = useLocation();
  const [unavailable, setUnavailable] = useState(false);
  const isFooter = placement === 'footer';
  const current = documents.find(kind => policyPath(kind) === pathname);
  // Preserve form data and recipient previews when opening policies from elsewhere in the app.
  const newTab =
    placement === 'profile' ||
    (isFooter && !current && !['/', '/about', '/pricing', '/occasions'].includes(pathname));
  const linkProps = newTab
    ? { target: '_blank', rel: 'noopener noreferrer', title: 'Opens in a new tab' }
    : {};

  function openChoices() {
    // Read on each click. The SDK may still be loading, or may have been replaced.
    try {
      const manager = window.AcceptThis;
      if (manager && manager.getState().status !== 'unavailable') {
        manager.openPreferences();
        setUnavailable(false);
        return;
      }
    } catch {
      // Never infer a choice or change storage if the provider can't open.
    }
    setUnavailable(true);
  }

  return (
    <nav
      aria-label={isFooter ? 'Footer policies and choices' : 'Policies and choices'}
      className={`text-sm text-neutral-700 dark:text-neutral-200 ${
        isFooter
          ? 'mt-5 border-t border-neutral-200 pt-3 text-center dark:border-neutral-700'
          : 'rounded-2xl border border-neutral-200 bg-white px-4 py-2 font-semibold sm:px-5 dark:border-neutral-700 dark:bg-neutral-850'
      }`}
    >
      <div
        role="group"
        aria-label="Policy documents"
        className={
          isFooter
            ? 'flex flex-wrap items-center justify-center gap-x-5'
            : 'grid grid-cols-2 items-center gap-x-3 gap-y-1 sm:grid-cols-3'
        }
      >
        {documents.map(kind => (
          <Link
            key={kind}
            to={policyPath(kind, current === kind ? (policyVersion(search) ?? undefined) : undefined)}
            {...linkProps}
            aria-current={current === kind ? 'page' : undefined}
            className="inline-flex min-h-10 items-center underline-offset-4 hover:underline aria-[current=page]:font-bold aria-[current=page]:text-primary-700 aria-[current=page]:underline dark:aria-[current=page]:text-primary-300"
          >
            {policyTitles[kind]}
          </Link>
        ))}
      </div>
      <div
        role="group"
        aria-label="Privacy controls"
        className={`flex flex-wrap items-center gap-x-5 font-semibold text-primary-700 dark:text-primary-300 ${
          isFooter
            ? 'justify-center'
            : 'mt-1 border-t border-neutral-200 pt-1 dark:border-neutral-700'
        }`}
      >
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 underline-offset-4 hover:underline"
          onClick={openChoices}
        >
          <SlidersHorizontal className="max-[400px]:hidden" size={16} aria-hidden="true" />
          Cookie choices
        </button>
        <Link
          to="/privacy#privacy-requests"
          {...linkProps}
          className="inline-flex min-h-11 items-center gap-2 underline-offset-4 hover:underline"
        >
          <ShieldCheck className="max-[400px]:hidden" size={16} aria-hidden="true" />
          Privacy requests
        </Link>
      </div>
      {unavailable && (
        <p role="alert" className="my-2 font-normal">
          Cookie choices are unavailable. Try again or use your browser settings to block or clear
          cookies for Reactlyve. Clearing cookies can sign you out.
        </p>
      )}
      {placement === 'reader' && !unavailable && (
        <p className="mb-2 font-normal text-neutral-600 dark:text-neutral-300">
          Use Cookie choices to reject optional cookies or withdraw your permission at any time.
        </p>
      )}
    </nav>
  );
}
