import type { ReactNode } from 'react';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import GuestBanner from '../components/common/GuestBanner';
import { classNames } from '../utils/classNames';

interface MainLayoutProps {
  children: ReactNode;
  className?: string;
  hideNavbar?: boolean;
  hideFooter?: boolean;
}

export default function MainLayout({
  children,
  className,
  hideNavbar,
  hideFooter,
}: MainLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-neutral-50 dark:bg-neutral-900" data-theme-target>
      {!hideNavbar && <Navbar />}
      <GuestBanner />
      <main id="main" tabIndex={-1} className={classNames('grow outline-none', className)}>
        {children}
      </main>
      {!hideFooter && <Footer />}
    </div>
  );
}
