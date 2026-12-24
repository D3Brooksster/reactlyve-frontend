import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';

export default function NotFound() {
  return (
    <MainLayout className="flex flex-col items-center justify-center px-5 py-20 text-center">
      <p className="text-7xl font-extrabold tracking-tight text-primary-600 dark:text-primary-400">
        404
      </p>
      <h1 className="mt-5 text-4xl font-extrabold">Page not found</h1>
      <p className="mt-3 text-neutral-600 dark:text-neutral-300">
        Check the address or ask the sender for a new link.
      </p>
      <Link to="/" className="btn btn-primary mt-7">
        <ArrowLeft size={17} aria-hidden="true" /> Back home
      </Link>
    </MainLayout>
  );
}
