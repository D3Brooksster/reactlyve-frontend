import type { ReactNode, RefObject } from 'react';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { X } from 'lucide-react';
import { classNames } from '../../utils/classNames';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  closeOnClickOutside?: boolean;
  className?: string;
  contentClassName?: string;
  initialFocus?: RefObject<HTMLElement>;
}

const sizes = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  full: 'max-w-full',
};

export default function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  closeOnClickOutside = true,
  className,
  contentClassName,
  initialFocus,
}: ModalProps) {
  return (
    <Dialog
      open={isOpen}
      className="fixed inset-0 z-50"
      onClose={closeOnClickOutside ? onClose : () => {}}
      initialFocus={initialFocus}
      onKeyDown={event => {
        if (!closeOnClickOutside && event.key === 'Escape') onClose();
      }}
    >
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-neutral-950/55 backdrop-blur-xs transition-opacity data-closed:opacity-0"
      />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-3 sm:p-5">
          <DialogPanel
            transition
            className={classNames(
              'w-full min-w-0 rounded-2xl bg-white p-5 text-neutral-900 shadow-xl transition data-closed:scale-95 data-closed:opacity-0 sm:p-6 dark:bg-neutral-850 dark:text-white',
              sizes[size],
              className
            )}
          >
            {title && (
              <div className="mb-5 flex items-center justify-between gap-3">
                <DialogTitle className="text-xl font-bold">{title}</DialogTitle>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={onClose}
                  className="icon-button -mr-2"
                >
                  <X aria-hidden="true" size={20} />
                </button>
              </div>
            )}
            <div className={contentClassName}>{children}</div>
            {footer && <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>}
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
