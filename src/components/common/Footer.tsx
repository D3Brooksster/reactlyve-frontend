import { Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BILLING_EMAIL } from '../constants/contact';
import Brand from './Brand';
import PolicyNavigation from './PolicyNavigation';

export default function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <div className="page-width py-7 text-sm text-neutral-700 dark:text-neutral-200">
        <div className="flex flex-col items-center justify-between gap-3 md:flex-row">
          <Brand />
          <nav
            aria-label="Footer"
            className="flex flex-col items-center gap-x-6 font-semibold underline-offset-4 sm:flex-row [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:gap-2 [&_a:hover]:underline"
          >
            <div className="flex gap-6">
              <Link to="/about">About</Link>
              <Link to="/occasions">Occasions</Link>
              <Link to="/pricing">Pricing</Link>
            </div>
            <div className="flex items-center gap-6 sm:before:h-5 sm:before:w-px sm:before:bg-neutral-200 dark:sm:before:bg-neutral-700">
              <a href="mailto:support@reactlyve.com">
                <Mail size={16} aria-hidden="true" /> Support
              </a>
              <a href={'mailto:' + BILLING_EMAIL}>
                <Mail size={16} aria-hidden="true" /> Billing
              </a>
            </div>
          </nav>
        </div>
        <PolicyNavigation placement="footer" />
        <p className="mt-6 text-right text-xs text-neutral-600 dark:text-neutral-400">
          © {new Date().getFullYear()} Reactlyve
        </p>
      </div>
    </footer>
  );
}
