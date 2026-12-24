import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { classNames } from '../../utils/classNames';

export default function DarkModeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  const Icon = theme === 'dark' ? Sun : Moon;

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={toggleTheme}
      className={classNames('icon-button', className)}
    >
      <Icon aria-hidden="true" size={20} />
    </button>
  );
}
