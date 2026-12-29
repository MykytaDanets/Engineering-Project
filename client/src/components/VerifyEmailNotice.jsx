import { useMutation } from '@tanstack/react-query';
import { resendVerification } from '../api/account';
import { useAuth } from '../hooks/useAuth';
import { errorText } from '../utils/errorText';

export default function VerifyEmailNotice() {
  const { user } = useAuth();
  const resend = useMutation({ mutationFn: resendVerification });

  return (
    <div className="border-b border-yellow-900 bg-yellow-950/40 px-4 py-2 sm:px-6">
      <p className="mx-auto max-w-2xl text-sm text-yellow-500">
        Confirm your email to get reminders and send invites. The link was sent to {user?.email}.{' '}
        {resend.isSuccess ? (
          <span className="font-semibold">Sent again.</span>
        ) : (
          <button
            onClick={() => resend.mutate()}
            disabled={resend.isPending}
            className="font-semibold underline underline-offset-2 disabled:opacity-50"
          >
            {resend.isPending ? 'Sending…' : 'Send again'}
          </button>
        )}
        {resend.isError && <span className="ml-1">{errorText(resend.error, 'Could not send it.')}</span>}
      </p>
    </div>
  );
}
