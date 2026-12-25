import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { exportMyData, deleteAccount } from '../api/account';
import { useSignOut } from '../hooks/useSignOut';

const card = 'rounded-2xl bg-gray-900 border border-gray-800 p-5 flex flex-col gap-3';
const heading = 'text-sm font-semibold text-gray-200';
const secondaryBtn = 'w-fit rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800 disabled:opacity-50 transition';
const errorText = (err) => err?.response?.data?.message || 'Something went wrong';

function downloadJson(data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `smart-grocery-planner-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportData({ online }) {
  const download = useMutation({ mutationFn: exportMyData, onSuccess: downloadJson });
  return (
    <section className={card}>
      <h2 className={heading}>Your data</h2>
      <p className="text-sm text-gray-500">Download your account, pantry, meal plans and shopping list as a JSON file.</p>
      <button onClick={() => download.mutate()} disabled={!online || download.isPending} className={secondaryBtn}>
        {download.isPending ? 'Preparing…' : 'Download my data'}
      </button>
      {download.isError && <p className="text-sm text-red-400">{errorText(download.error)}</p>}
    </section>
  );
}

export function DeleteAccount({ online }) {
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const remove = useMutation({ mutationFn: () => deleteAccount(password), onSuccess: signOut });

  function cancel() {
    setOpen(false);
    setPassword('');
    remove.reset();
  }

  return (
    <section className={card}>
      <h2 className={heading}>Delete account</h2>
      <p className="text-sm text-gray-500">
        Deletes your account, pantry, meal plans and shopping list for good. A Premium subscription is cancelled right away.
        What you share with a household stays with its other members.
      </p>
      {open ? (
        <form onSubmit={(e) => { e.preventDefault(); remove.mutate(); }} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm text-gray-300">
            Enter your password to confirm
            <input
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100 outline-none focus:ring-2 focus:ring-green-700"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!online || !password || remove.isPending}
              className="rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-red-100 hover:bg-red-700 disabled:opacity-50 transition"
            >
              {remove.isPending ? 'Deleting…' : 'Delete for good'}
            </button>
            <button type="button" onClick={cancel} disabled={remove.isPending} className={secondaryBtn}>Cancel</button>
          </div>
          {remove.isError && <p className="text-sm text-red-400">{errorText(remove.error)}</p>}
        </form>
      ) : (
        <button
          onClick={() => setOpen(true)}
          disabled={!online}
          className="w-fit rounded-lg border border-red-900 px-4 py-2 text-sm text-red-400 hover:bg-red-950 disabled:opacity-50 transition"
        >
          Delete account
        </button>
      )}
    </section>
  );
}
