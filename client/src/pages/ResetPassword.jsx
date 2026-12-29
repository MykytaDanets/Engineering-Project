import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import AuthCard from '../components/AuthCard';
import InputField from '../components/InputField';
import { resetPassword } from '../api/account';
import { newPasswordErrors } from '../utils/password';
import { errorText } from '../utils/errorText';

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
        <Link to="/login" className="btn btn-primary btn-lg block">
          Sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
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
          label="Confirm password"
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={set}
          error={errors.confirm}
        />
        {reset.isError && (
          <p className="text-sm text-red-400">
            {errorText(reset.error, 'Something went wrong.')}{' '}
            <Link to="/forgot-password" className="underline">
              Get a new link
            </Link>
          </p>
        )}
        <button type="submit" disabled={reset.isPending} className="btn btn-primary btn-lg">
          {reset.isPending ? 'Saving…' : 'Change password'}
        </button>
      </form>
    </AuthCard>
  );
}
