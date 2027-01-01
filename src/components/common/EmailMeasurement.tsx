import { policyPath } from '../../utils/policyLinks';

export default function EmailMeasurement() {
  return (
    <span className="mt-2 block text-sm leading-5">
      Brevo delivers emails for Reactlyve, including verification links from AcceptThis. It may
      record image loads and link clicks.{' '}
      <a
        className="font-semibold underline underline-offset-2"
        href={policyPath('cookies')}
        rel="noopener noreferrer"
        target="_blank"
      >
        How email measurement works
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </span>
  );
}
