import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import InputField from '../components/InputField';

export default function Login() {
  const { login, isAuthLoading, sessionExpired } = useAuth();
  const { state } = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');

  function validate() {
    const validationErrors = {};
    if (!form.email.trim()) validationErrors.email = 'Email is required';
    else if (!/^\S+@\S+\.\S+$/.test(form.email)) validationErrors.email = 'Enter a valid email';
    if (!form.password) validationErrors.password = 'Password is required';
    return validationErrors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const fieldErrors = validate();
    if (Object.keys(fieldErrors).length) { setErrors(fieldErrors); return; }
    setErrors({});
    setServerError('');
    try {
      await login(form.email, form.password);
    } catch (err) {
      setServerError(err.response?.data?.message || 'Something went wrong');
    }
  }

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950 px-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-800 bg-gray-900 p-6 sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-gray-100">Welcome back</h1>
          <p className="mt-1 text-sm text-gray-500">Sign in to your pantry</p>
        </div>

        {sessionExpired && !serverError && (
          <div className="mb-4 rounded-lg bg-yellow-500/10 p-3 text-sm text-yellow-500">Your session has expired. Sign in again to continue.</div>
        )}

        {serverError && (
          <div className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">{serverError}</div>
        )}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <InputField
            label="Email"
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={handleChange}
            error={errors.email}
          />
          <InputField
            label="Password"
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={handleChange}
            error={errors.password}
          />

          <button
            type="submit"
            disabled={isAuthLoading}
            className="mt-2 rounded-lg bg-green-800 py-2.5 text-sm font-semibold text-green-100 transition hover:bg-green-700 disabled:opacity-60"
          >
            {isAuthLoading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="mt-4 text-center text-sm">
          <Link to="/forgot-password" className="text-gray-500 hover:underline">Forgot your password?</Link>
        </p>

        <p className="mt-3 text-center text-sm text-gray-500">
          No account yet?{' '}
          <Link to="/register" state={state} className="font-medium text-green-600 hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
