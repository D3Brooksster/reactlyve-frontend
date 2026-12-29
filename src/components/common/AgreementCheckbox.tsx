import { useId, type Dispatch } from 'react';
import { policyPath, policyTitles } from '../../utils/policyLinks';

interface AgreementCheckboxProps {
  kind: 'terms' | 'acceptable' | 'subscription';
  version: number;
  emailRequired?: true;
  describedBy?: string;
  checked: boolean;
  onChange: Dispatch<boolean>;
}

export function AgreementDisclosure({ id, emailRequired }: { id: string; emailRequired?: true }) {
  return (
    <p id={id} className="mt-2 text-sm leading-5 text-neutral-600 dark:text-neutral-300">
      {emailRequired
        ? 'To record your agreement, we send your account email address to AcceptThis to create a customer reference specific to Reactlyve. This does not sign you up for marketing.'
        : 'We send AcceptThis a random reference for your account.'}
    </p>
  );
}

export default function AgreementCheckbox({
  kind,
  version,
  emailRequired,
  describedBy,
  checked,
  onChange,
}: AgreementCheckboxProps) {
  const id = useId();
  const title = policyTitles[kind];
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        autoComplete="off"
        required
        className="mt-0.5 size-5 shrink-0 rounded border-neutral-300 text-primary-600"
        aria-label={`I agree to the ${title}.`}
        aria-describedby={describedBy ?? `${id}-disclosure`}
        checked={checked}
        onChange={event => onChange(event.target.checked)}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="cursor-pointer font-semibold">
          I agree to the{' '}
        </label>
        <a
          href={policyPath(kind, version)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Read ${title}, version ${version} (opens in a new tab)`}
          className="font-semibold underline underline-offset-2"
        >
          {title}
        </a>
        <span className="ml-2 whitespace-nowrap text-sm text-neutral-600 dark:text-neutral-300">
          Version {version}
        </span>
        {!describedBy && (
          <AgreementDisclosure id={`${id}-disclosure`} emailRequired={emailRequired} />
        )}
      </div>
    </div>
  );
}
