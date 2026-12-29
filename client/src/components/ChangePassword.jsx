import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import InputField from './InputField';
import { changePassword } from '../api/account';
import { newPasswordErrors } from '../utils/password';
import { errorText } from '../utils/errorText';

const EMPTY = { current: '', password: '', confirm: '' };

export default function ChangePassword({ online }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const change = useMutation({
    mutationFn: () => changePassword(form.current, form.password),
    onSuccess: ({ token }) => {
      localStorage.setItem('token', token);
      close();
    },
  });

  function close() {
    setOpen(false);
    setForm(EMPTY);
    setErrors({});
  }

  function handleSubmit(e) {
    e.preventDefault();
    const found = newPasswordErrors(form.password, form.confirm);
    if (!form.current) found.current = 'Enter your current password';
    setErrors(found);
    if (!Object.keys(found).length) change.mutate();
  }

  return (
    <section className="card p-5 flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-gray-200">Password</h2>
      {open ? (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
          <InputField
            label="Current password"
            id="current"
            name="current"
            type="password"
            autoComplete="current-password"
            value={form.current}
            onChange={set}
            error={errors.current}
          />
          <InputField
            label="New password"
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={set}
            error={errors.password}
          />
          <InputField
            label="Confirm new password"
            id="confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            value={form.confirm}
            onChange={set}
            error={errors.confirm}
          />
          {change.isError && <p className="text-sm text-red-400">{errorText(change.error)}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!online || change.isPending} className="btn btn-primary">
              {change.isPending ? 'Saving…' : 'Change password'}
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                change.reset();
              }}
              className="btn btn-secondary"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className={`text-sm ${change.isSuccess ? 'text-green-600' : 'text-gray-500'}`}>
            {change.isSuccess
              ? 'Password changed. Your other devices were signed out.'
              : 'Changing it signs you out on your other devices.'}
          </p>
          <button
            onClick={() => {
              change.reset();
              setOpen(true);
            }}
            disabled={!online}
            className="btn btn-secondary w-fit"
          >
            Change password
          </button>
        </>
      )}
    </section>
  );
}
