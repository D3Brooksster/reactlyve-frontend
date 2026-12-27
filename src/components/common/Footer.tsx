import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BILLING_EMAIL } from '../constants/contact';
import Brand from './Brand';

export default function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <div className="page-width py-8 text-sm text-neutral-600 dark:text-neutral-300">
        <div className="flex flex-col items-center justify-between gap-5 md:flex-row">
          <Brand />
          <nav
            aria-label="Footer"
            className="flex flex-wrap justify-center gap-x-6 gap-y-3 font-medium [&_a:hover]:underline"
          >
            <Link to="/occasions">Occasions</Link>
            <Link to="/pricing">Pricing</Link>
            <Link to="/about">About</Link>
            <a href="mailto:support@reactlyve.com">Support</a>
            <a href={'mailto:' + BILLING_EMAIL}>Billing</a>
          </nav>
          <span>© {new Date().getFullYear()} Reactlyve</span>
        </div>
        <nav
          aria-label="Policies, privacy and cookie settings"
          className="mt-5 flex flex-wrap justify-center gap-x-6 gap-y-3 border-t border-neutral-200 pt-5 dark:border-neutral-700 [&_a:hover]:underline"
        >
          <Link to="/terms">Terms of Use</Link>
          <Link to="/acceptable-use">Acceptable Use Policy</Link>
          <Link to="/subscription-terms">Subscription Terms</Link>
          <Link to="/privacy">Privacy Notice</Link>
          <Link to="/privacy#privacy-requests">Privacy requests</Link>
          <Link to="/ai-use">AI Use Notice</Link>
          <Link to="/cookie-policy">Cookie Policy</Link>
          <button
            type="button"
            className="hover:underline"
            onClick={() => {
              if (window.AcceptThis) window.AcceptThis.openPreferences();
              else toast.error('Cookie settings are unavailable. Please reload the page and try again.');
            }}
          >
            Cookie settings
          </button>
        </nav>
      </div>
    </footer>
  );
}
