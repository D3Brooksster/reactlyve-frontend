import { type ButtonHTMLAttributes, type ElementType, type ReactNode, forwardRef } from 'react';
import { LoaderCircle } from 'lucide-react';
import { classNames } from '../../utils/classNames';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
  as?: ElementType;
  href?: string;
  target?: string;
}

const variants = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  outline: 'btn-outline',
  danger: 'btn-danger',
  ghost: 'btn-ghost',
};

const sizes = {
  sm: 'min-h-9 rounded-lg px-3 py-1.5 text-sm',
  md: '',
  lg: 'min-h-12 px-6 py-3 text-base',
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    isLoading,
    leftIcon,
    rightIcon,
    fullWidth,
    className,
    disabled,
    as: Component = 'button',
    href,
    target,
    ...props
  },
  ref
) {
  const inactive = disabled || isLoading;
  return (
    <Component
      ref={ref}
      className={classNames(
        'btn',
        sizes[size],
        variants[variant],
        fullWidth && 'w-full',
        className
      )}
      aria-busy={isLoading || undefined}
      {...(Component === 'a'
        ? { href: inactive ? undefined : href, target, 'aria-disabled': inactive }
        : { disabled: inactive })}
      {...props}
    >
      {isLoading ? (
        <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" />
      ) : (
        leftIcon
      )}
      {children}
      {!isLoading && rightIcon}
    </Component>
  );
});

export default Button;
