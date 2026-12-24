import { Link } from 'react-router-dom';
import { MailWarning, RefreshCw } from 'lucide-react';
import Button from '../common/Button';

interface RecipientErrorProps {
  title: string;
  description: string;
  retry?: boolean;
}

const RecipientError = ({ title, description, retry }: RecipientErrorProps) => (
  <section role="alert" className="card mx-auto w-full max-w-md text-center sm:p-8">
    <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300">
      <MailWarning aria-hidden="true" />
    </div>
    <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">{title}</h1>
    <p className="mt-2 mb-6 text-neutral-600 dark:text-neutral-300">{description}</p>
    {retry ? (
      <Button onClick={() => window.location.reload()} leftIcon={<RefreshCw size={16} />}>
        Try again
      </Button>
    ) : (
      <Link to="/" className="btn btn-outline">
        Back to Reactlyve
      </Link>
    )}
  </section>
);

export default RecipientError;
