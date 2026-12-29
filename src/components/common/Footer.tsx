import { Link } from 'react-router-dom';
import { BILLING_EMAIL } from '../constants/contact';
import Brand from './Brand';
import PolicyNavigation from './PolicyNavigation';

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
        <PolicyNavigation placement="footer" />
      </div>
    </footer>
  );
}
