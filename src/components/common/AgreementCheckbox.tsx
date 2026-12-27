import type { Dispatch } from 'react';

const publisher = 'https://api.acceptthis.co.uk/p/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb';
const names = {
  terms: 'Terms of Use',
  acceptable: 'Acceptable Use Policy',
  subscription: 'Subscription Terms',
};

interface AgreementCheckboxProps {
  kind: keyof typeof names;
  version: number;
  emailRequired?: true;
  checked: boolean;
  onChange: Dispatch<boolean>;
}

export default function AgreementCheckbox({
  kind,
  version,
  emailRequired,
  checked,
  onChange,
}: AgreementCheckboxProps) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={kind}
        type="checkbox"
        required
        className="mt-0.5 size-5 shrink-0 rounded border-neutral-300 text-primary-600"
        aria-describedby={`${kind}-disclosure`}
        checked={checked}
        onChange={event => onChange(event.target.checked)}
      />
      <div>
        <label htmlFor={kind} className="cursor-pointer font-semibold">
          I agree to the {names[kind]}.
        </label>
        <a
          href={`${publisher}/${kind}?area=*&lang=en&source=${version}&v=${version}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Read ${names[kind]}, version ${version} (opens in a new tab)`}
          className="mt-1 block w-fit text-sm underline underline-offset-2"
        >
          Read version {version}
        </a>
        <p
          id={`${kind}-disclosure`}
          className="mt-2 text-sm leading-5 text-neutral-600 dark:text-neutral-300"
        >
          {emailRequired
            ? 'When you submit, we send your account email address to AcceptThis to create a customer reference specific to Reactlyve. This does not sign you up for marketing.'
            : 'We send AcceptThis a random reference for your account.'}
        </p>
      </div>
    </div>
  );
}
