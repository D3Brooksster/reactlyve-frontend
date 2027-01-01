import { CameraOff, RefreshCw } from 'lucide-react';
import Button from '../common/Button';

interface PermissionRequestProps {
  onRetry: () => void;
  onCancel?: () => void;
}

const PermissionRequest = ({ onRetry, onCancel }: PermissionRequestProps) => (
  <section className="rounded-2xl bg-neutral-50 p-4 text-sm dark:bg-neutral-800">
    <div role="alert">
      <h2 className="flex items-center justify-center gap-2 font-semibold text-neutral-900 dark:text-white">
        <CameraOff size={18} aria-hidden="true" /> Camera or microphone unavailable
      </h2>
      <p className="mt-2 text-pretty text-neutral-600 dark:text-neutral-300">
        Allow both in your browser’s site permissions and your device settings. Close any other app
        using your camera, then try again. If you opened this in an app, try Safari on iPhone or
        Chrome on Android.
      </p>
    </div>
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      <Button onClick={onRetry} leftIcon={<RefreshCw size={16} />}>
        Try again
      </Button>
      {onCancel && (
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  </section>
);

export default PermissionRequest;
