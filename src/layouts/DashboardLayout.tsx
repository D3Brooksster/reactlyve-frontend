import type { ReactNode } from 'react';
import MainLayout from './MainLayout';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <MainLayout className="mx-auto w-full min-w-0 max-w-6xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      {children}
    </MainLayout>
  );
}
