import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BILLING_EMAIL } from '../constants/contact';
import Brand from './Brand';

export default function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <div className="page-width flex flex-col items-center gap-5 py-8 text-sm text-neutral-600 xl:flex-row xl:justify-between dark:text-neutral-300">
        <Brand />
        <nav
          aria-label="Footer"
          className="flex flex-wrap justify-center gap-x-6 gap-y-3 font-medium [&_a:hover]:underline"
        >
          <Link to="/occasions">Occasions</Link>
          <Link to="/pricing">Pricing</Link>
          <Link to="/about">About</Link>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms of Service</Link>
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
          <a href="mailto:support@reactlyve.com">Support</a>
          <a href={'mailto:' + BILLING_EMAIL}>Billing</a>
        </nav>
        <span>© {new Date().getFullYear()} Reactlyve</span>
      </div>
    </footer>
  );
}
