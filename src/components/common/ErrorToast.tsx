import { Info, TriangleAlert } from 'lucide-react';
import toast from 'react-hot-toast';

interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'warning' | 'info';
  duration?: number;
}

export function showToast({ message, type = 'info', duration = 5000 }: ToastProps) {
  if (type === 'success' || type === 'error') return toast[type](message, { duration });
  return toast(message, {
    duration,
    icon:
      type === 'warning' ? (
        <TriangleAlert aria-hidden="true" className="text-amber-300" />
      ) : (
        <Info aria-hidden="true" />
      ),
  });
}
