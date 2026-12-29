import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import AuthCard from '../components/AuthCard';
import { verifyEmail } from '../api/account';
import { errorText } from '../utils/errorText';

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
    ? errorText(error, 'Check your connection and open the link again.')
    : !isPending && 'Thank you. Reminders and invites are switched on.';

  return (
    <AuthCard title={title} subtitle={subtitle}>
      {!isPending && (
        <Link to="/pantry" className="btn btn-primary btn-lg block">
          Go to my pantry
        </Link>
      )}
    </AuthCard>
  );
}
