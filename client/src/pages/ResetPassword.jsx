import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import AuthCard from '../components/AuthCard';
import InputField from '../components/InputField';
import { resetPassword } from '../api/account';
import { newPasswordErrors } from '../utils/password';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const reset = useMutation({ mutationFn: () => resetPassword(params.get('token') ?? '', form.password) });
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  function handleSubmit(e) {
    e.preventDefault();
    const found = newPasswordErrors(form.password, form.confirm);
    setErrors(found);
    if (!Object.keys(found).length) reset.mutate();
  }

  if (reset.isSuccess) {
    return (
      <AuthCard title="Password changed" subtitle="You have been signed out on all devices">
        <Link to="/login" className="block rounded-lg bg-green-800 py-2.5 text-center text-sm font-semibold text-green-100 transition hover:bg-green-700">
          Sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <InputField label="New password" id="password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={set} error={errors.password} />
        <InputField label="Confirm password" id="confirm" name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set} error={errors.confirm} />
        {reset.isError && (
          <p className="text-sm text-red-400">
            {reset.error?.response?.data?.message || 'Something went wrong.'}{' '}
            <Link to="/forgot-password" className="underline">Get a new link</Link>
          </p>
        )}
        <button
          type="submit"
          disabled={reset.isPending}
          className="rounded-lg bg-green-800 py-2.5 text-sm font-semibold text-green-100 transition hover:bg-green-700 disabled:opacity-60"
        >
          {reset.isPending ? 'Saving…' : 'Change password'}
        </button>
      </form>
    </AuthCard>
  );
}
