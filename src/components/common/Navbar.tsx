import { Menu, MenuButton, MenuItems, MenuItem } from '@headlessui/react';
import { ChevronDown, LogOut, Menu as MenuIcon, Plus, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Brand from './Brand';
import DarkModeToggle from './DarkModeToggle';

const marketingLinks = [
  { to: '/occasions', label: 'Occasions' },
  { to: '/pricing', label: 'Pricing' },
];

const publicLinks = [
  { to: '/', label: 'Home' },
  { to: '/#how-it-works', label: 'How it works' },
  ...marketingLinks,
  { to: '/#faq', label: 'FAQ' },
];

const accountLinks = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/profile', label: 'My profile' },
];

const itemStyle =
  'flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold data-focus:bg-neutral-100 dark:data-focus:bg-neutral-800';

export default function Navbar() {
  const { user, error, isSigningOut, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const links = user
    ? [
        ...accountLinks,
        ...(user.role === 'admin' ? [{ to: '/admin', label: 'Admin' }] : []),
        ...marketingLinks,
      ]
    : publicLinks;
  const current = pathname.startsWith('/occasions/') ? '/occasions' : pathname + hash;
  const signOut = async () => {
    if (await logout()) navigate('/', { replace: true });
  };

  return (
    <header className="relative z-30 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-4 focus:text-neutral-900"
        href="#main"
      >
        Skip to content
      </a>
      <nav
        aria-label="Main"
        className="page-width flex h-[4.25rem] items-center justify-between gap-2 max-[370px]:gap-0 max-[370px]:px-3 md:h-20"
      >
        <Brand />
        <div className="hidden items-center gap-4 min-[850px]:flex lg:gap-6 xl:gap-10">
          {links.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              aria-current={current === to ? 'page' : undefined}
              className="py-2 text-[15px] font-semibold text-neutral-700 transition-colors hover:text-primary-600 aria-[current=page]:text-primary-600 dark:text-neutral-200 dark:hover:text-primary-400 dark:aria-[current=page]:text-primary-400"
            >
              {label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-1 sm:gap-3">
          <DarkModeToggle />
          {user
            ? pathname !== '/create' && (
                <Link
                  to="/create"
                  aria-label="Create a message"
                  className="btn btn-primary max-sm:size-10 max-sm:min-h-10 max-sm:rounded-full max-sm:p-0"
                >
                  <Plus size={17} aria-hidden="true" />{' '}
                  <span className="hidden sm:inline">Create</span>
                </Link>
              )
            : pathname !== '/login' && (
                <Link to="/login" className="btn btn-ink max-[370px]:px-3">
                  Sign in
                </Link>
              )}
          <Menu as="div" className={user ? 'relative' : 'relative min-[850px]:hidden'}>
            {({ open }) => (
              <>
                <MenuButton
                  className="flex min-h-10 min-w-10 items-center justify-center gap-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  aria-label={user ? 'Account and navigation' : 'Navigation menu'}
                >
                  {user ? (
                    <>
                      {user.picture ? (
                        <img
                          className="size-9 rounded-full object-cover"
                          src={user.picture}
                          alt=""
                        />
                      ) : (
                        <span className="grid size-9 place-items-center rounded-full bg-primary-100 text-sm font-bold text-primary-800">
                          {(user.name || user.email)?.[0]?.toUpperCase()}
                        </span>
                      )}
                      <ChevronDown size={15} className="hidden min-[850px]:block" />
                    </>
                  ) : open ? (
                    <X size={20} />
                  ) : (
                    <MenuIcon size={21} />
                  )}
                </MenuButton>
                <MenuItems className="absolute right-0 z-50 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-2xl border border-neutral-200 bg-white p-1.5 text-neutral-800 shadow-lg focus:outline-none dark:border-neutral-700 dark:bg-neutral-850 dark:text-white">
                  {user && (
                    <div className="mb-1 border-b border-neutral-200 px-3 py-3 dark:border-neutral-700">
                      <p className="truncate text-sm font-bold">{user.name}</p>
                      <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                        {user.email}
                      </p>
                    </div>
                  )}
                  {user && pathname !== '/create' && (
                    <MenuItem>
                      <Link className={itemStyle} to="/create">
                        Create a message
                      </Link>
                    </MenuItem>
                  )}
                  {links.map(({ to, label }) => (
                    <MenuItem key={to}>
                      <Link
                        className={itemStyle}
                        to={to}
                        aria-current={current === to ? 'page' : undefined}
                      >
                        {label}
                      </Link>
                    </MenuItem>
                  ))}
                  {user && (
                    <MenuItem disabled={isSigningOut}>
                      <button
                        className={itemStyle}
                        disabled={isSigningOut}
                        onClick={signOut}
                      >
                        <LogOut size={16} aria-hidden="true" /> Sign out
                      </button>
                    </MenuItem>
                  )}
                </MenuItems>
              </>
            )}
          </Menu>
        </div>
      </nav>
      {user && isSigningOut && <p role="status" className="page-width pb-3 text-sm">Signing out…</p>}
      {user && error && (
        <p role="alert" className="page-width pb-3 text-sm text-red-700 dark:text-red-300">
          {error}{' '}
          <button type="button" className="font-semibold underline" onClick={signOut}>
            Retry sign-out
          </button>
        </p>
      )}
    </header>
  );
}
