import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import InputField from '../components/InputField';

export default function Register() {
  const { register, isAuthLoading } = useAuth();
  const { state } = useLocation();

  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');

  function validate() {
    const validationErrors = {};
    if (!form.name.trim()) validationErrors.name = 'Name is required';
    if (!form.email.trim()) validationErrors.email = 'Email is required';
    else if (!/^\S+@\S+\.\S+$/.test(form.email)) validationErrors.email = 'Enter a valid email';
    if (!form.password) validationErrors.password = 'Password is required';
    else if (form.password.length < 6) validationErrors.password = 'At least 6 characters';
    if (form.confirm !== form.password) validationErrors.confirm = 'Passwords do not match';
    return validationErrors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const fieldErrors = validate();
    if (Object.keys(fieldErrors).length) { setErrors(fieldErrors); return; }
    setErrors({});
    setServerError('');
    try {
      await register(form.name, form.email, form.password);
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
          <h1 className="text-2xl font-bold text-gray-100">Create account</h1>
          <p className="mt-1 text-sm text-gray-500">Start planning smarter meals</p>
        </div>

        {serverError && (
          <div className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">{serverError}</div>
        )}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <InputField
            label="Full name"
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            maxLength={80}
            value={form.name}
            onChange={handleChange}
            error={errors.name}
          />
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
            autoComplete="new-password"
            value={form.password}
            onChange={handleChange}
            error={errors.password}
          />
          <InputField
            label="Confirm password"
            id="confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            value={form.confirm}
            onChange={handleChange}
            error={errors.confirm}
          />

          <button
            type="submit"
            disabled={isAuthLoading}
            className="mt-2 rounded-lg bg-green-800 py-2.5 text-sm font-semibold text-green-100 transition hover:bg-green-700 disabled:opacity-60"
          >
            {isAuthLoading ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-gray-500">
          What we store and who gets it: <Link to="/privacy" className="underline">privacy</Link>.
        </p>

        <p className="mt-6 text-center text-sm text-gray-500">
          Already have an account?{' '}
          <Link to="/login" state={state} className="font-medium text-green-600 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
