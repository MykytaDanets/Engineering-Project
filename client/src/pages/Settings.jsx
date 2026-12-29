import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import NavBar from '../components/NavBar';
import ChangePassword from '../components/ChangePassword';
import { ExportData, DeleteAccount } from '../components/DataSettings';
import { usePlan } from '../hooks/usePlan';
import { useOnline } from '../hooks/useOnline';
import { getMe, updateMe } from '../api/household';
import { THEMES, getTheme, setTheme } from '../theme';
import { errorText } from '../utils/errorText';

const heading = 'text-sm font-semibold text-gray-200';
const textLink = 'text-green-600 hover:text-green-500';

function Choices({ options, value, onChange }) {
  return (
    <div className="flex gap-2">
      {options.map(([id, label]) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          aria-pressed={value === id}
          className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
            value === id ? 'border-green-700 bg-green-900/40 text-green-600' : 'border-gray-700 text-gray-400 hover:bg-gray-800'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Appearance() {
  const [theme, setChoice] = useState(getTheme);
  return (
    <section className="card p-5 flex flex-col gap-3">
      <h2 className={heading}>Appearance</h2>
      <Choices
        options={THEMES}
        value={theme}
        onChange={(t) => {
          setTheme(t);
          setChoice(t);
        }}
      />
    </section>
  );
}

function Reminders({ online }) {
  const qc = useQueryClient();
  const { isPremium } = usePlan();
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: getMe });
  const update = useMutation({
    mutationFn: (emailReminders) => updateMe({ emailReminders }),
    onSuccess: (user) => qc.setQueryData(['me'], user),
  });

  return (
    <section className="card p-5 flex flex-col gap-3">
      <h2 className={heading}>Expiry reminders</h2>
      {isPremium ? (
        <label className="flex items-start gap-3 text-sm text-gray-400">
          <input
            type="checkbox"
            checked={me?.emailReminders ?? true}
            disabled={!online || !me || update.isPending}
            onChange={(e) => update.mutate(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-green-700"
          />
          Email me in the morning when pantry items expire within 2 days, with recipes that use them. Each item is mentioned once.
        </label>
      ) : (
        <p className="text-sm text-gray-500">
          Email reminders before food expires are part of{' '}
          <Link to="/pricing" className={textLink}>
            Premium
          </Link>
          .
        </p>
      )}
      {update.isError && <p className="text-sm text-red-400">{errorText(update.error)}</p>}
    </section>
  );
}

export default function Settings() {
  const online = useOnline();
  const { data: plan } = usePlan();
  return (
    <div className="min-h-screen bg-gray-950">
      <NavBar />
      <main className="mx-auto max-w-2xl px-4 pt-6 pb-28 sm:px-6 sm:pb-6 flex flex-col gap-6">
        <h1 className="text-xl font-bold text-gray-100">Settings</h1>
        {!online && <p className="text-sm text-yellow-500">Offline – only the appearance can be changed right now.</p>}
        <Appearance />
        {plan && <Reminders online={online} />}
        <ChangePassword online={online} />
        <ExportData online={online} />
        <DeleteAccount online={online} />
        <p className="text-center text-sm">
          <Link to="/privacy" className="text-gray-500 hover:underline">
            Privacy
          </Link>
        </p>
      </main>
    </div>
  );
}
