import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import AuthCard from '../components/AuthCard';
import { verifyEmail } from '../api/account';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const token = params.get('token') ?? '';
  const { isPending, isError, error } = useQuery({
    queryKey: ['verify-email', token],
    queryFn: async () => {
      const result = await verifyEmail(token);
      qc.invalidateQueries({ queryKey: ['plan'] });
      return result;
    },
    staleTime: Infinity,
    retry: false,
  });

  const title = isPending ? 'Confirming your email…' : isError ? 'Email not confirmed' : 'Email confirmed';
  const subtitle = isError
    ? error?.response?.data?.message || 'Check your connection and open the link again.'
    : !isPending && 'Thank you. Reminders and invites are switched on.';

  return (
    <AuthCard title={title} subtitle={subtitle}>
      {!isPending && (
        <Link to="/pantry" className="block rounded-lg bg-green-800 py-2.5 text-center text-sm font-semibold text-green-100 transition hover:bg-green-700">
          Go to my pantry
        </Link>
      )}
    </AuthCard>
  );
}
