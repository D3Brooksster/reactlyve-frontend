import { useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../common/Button';

interface MediaReviewProps {
  status: string;
  details?: string | null;
  requestReview: () => Promise<unknown>;
}

export default function MediaReview({ status, details, requestReview }: MediaReviewProps) {
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const request = async () => {
    setSubmitting(true);
    try {
      await requestReview();
      setSubmitted(true);
      toast.success('Submitted for manual review');
    } catch {
      toast.error('Could not request a review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl bg-neutral-100 p-4 text-sm dark:bg-neutral-900">
      {status === 'pending' ? (
        <p role="status">This media is being checked before it can be shown.</p>
      ) : status === 'manual_review' || submitted ? (
        <p role="status">This media is awaiting manual review.</p>
      ) : (
        <>
          <p className="mb-3 break-words">This media didn’t pass moderation. {details}</p>
          <Button size="sm" variant="outline" onClick={request} isLoading={submitting}>
            Request manual review
          </Button>
        </>
      )}
    </div>
  );
}
