import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import AuthCard from '../components/AuthCard';
import InputField from '../components/InputField';
import { forgotPassword } from '../api/account';
import { errorText } from '../utils/errorText';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const send = useMutation({ mutationFn: () => forgotPassword(email.trim()) });

  return (
    <AuthCard title="Reset your password" subtitle="We’ll email you a link to choose a new one">
      {send.isSuccess ? (
        <p className="text-center text-sm text-gray-300">
          If there is an account for {email.trim()}, the link is on its way. It works for one hour. Check your spam folder too.
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate();
          }}
          className="flex flex-col gap-4"
        >
          <InputField
            label="Email"
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={send.isError ? errorText(send.error) : ''}
          />
          <button type="submit" disabled={!email.trim() || send.isPending} className="btn btn-primary btn-lg">
            {send.isPending ? 'Sending…' : 'Send link'}
          </button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="font-medium text-green-600 hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthCard>
  );
}
