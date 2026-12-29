import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../hooks/useAuth';
import { usePlan } from '../hooks/usePlan';
import { useOnline } from '../hooks/useOnline';
import VerifyEmailNotice from './VerifyEmailNotice';
import { useSignOut } from '../hooks/useSignOut';
import { db } from '../offline/db';

const PAGES = [
  ['/pantry', 'Pantry', 'M5 8h14M7 8v12h10V8M8 4h8v4H8zM10 13h4'],
  ['/recipes', 'Recipes', 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 4-3 7h3v11'],
  ['/scan', 'Scan', 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16'],
  ['/planner', 'Planner', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['/shopping', 'Shopping', 'M3 4h2l2.5 11h10L20 7H6M9 20h.01M16 20h.01'],
];

const topLink = ({ isActive }) =>
  `px-2.5 py-1.5 rounded-lg text-sm font-medium transition ${
    isActive ? 'bg-green-900/40 text-green-600' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-100'
  }`;

const tabLink = ({ isActive }) =>
  `flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium ${isActive ? 'text-green-600' : 'text-gray-500'}`;

const menuItem = 'block w-full px-4 py-2.5 text-left text-sm text-gray-300 hover:bg-gray-800';

function Icon({ path }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

function AccountMenu({ isPremium, plan }) {
  const { user } = useAuth();
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const unsynced = useLiveQuery(() => db.outbox.count(), [], 0);
  const close = () => setOpen(false);

  async function handleLogout() {
    close();
    if (
      unsynced &&
      !window.confirm(
        `${unsynced} shopping list change${unsynced === 1 ? " hasn't" : "s haven't"} synced yet and will be lost. Log out anyway?`,
      )
    )
      return;
    await signOut();
  }

  return (
    <div className="relative" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="btn btn-secondary btn-sm text-sm">
        Menu
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} />
          <div className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border border-gray-700 bg-gray-900 py-1 shadow-2xl">
            <div className="border-b border-gray-800 px-4 py-2.5">
              <p className="truncate text-sm font-semibold text-gray-100">{user?.name}</p>
              {!isPremium && plan?.remaining?.searches != null && (
                <p className="text-xs text-gray-500">
                  {plan.remaining.searches} of {plan.limits.searches} searches left today
                </p>
              )}
            </div>
            <NavLink to="/household" onClick={close} className={menuItem}>
              Household
            </NavLink>
            <NavLink to="/pricing" onClick={close} className={menuItem}>
              {isPremium ? 'Subscription' : 'Upgrade'}
            </NavLink>
            <NavLink to="/settings" onClick={close} className={menuItem}>
              Settings
            </NavLink>
            <button onClick={handleLogout} className={`${menuItem} border-t border-gray-800`}>
              Log out
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function NavBar() {
  const { data: plan, isPremium } = usePlan();
  const online = useOnline();

  return (
    <>
      <header className="bg-gray-900 border-b border-gray-800 px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-2xl flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-green-600 sm:hidden">Smart Grocery Planner</span>
          <nav aria-label="Pages" className="-ml-2.5 hidden items-center gap-1 sm:flex">
            {PAGES.map(([to, label]) => (
              <NavLink key={to} to={to} className={topLink}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {!online && (
              <span className="rounded-full bg-yellow-900/50 px-2 py-0.5 text-xs font-semibold text-yellow-500">Offline</span>
            )}
            {isPremium && (
              <span className="rounded-full bg-green-900/50 px-2 py-0.5 text-xs font-semibold text-green-600">Premium</span>
            )}
            <AccountMenu isPremium={isPremium} plan={plan} />
          </div>
        </div>
      </header>
      {online && plan?.emailVerified === false && <VerifyEmailNotice />}

      <nav
        aria-label="Pages"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-800 bg-gray-900 pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {PAGES.map(([to, label, path]) => (
          <NavLink key={to} to={to} className={tabLink}>
            <Icon path={path} />
            {label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
