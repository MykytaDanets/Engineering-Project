import { Link } from 'react-router-dom';
import AuthCard from '../components/AuthCard';

export default function NotFound() {
  return (
    <AuthCard title="Page not found" subtitle="The address may be mistyped, or the page has moved.">
      <Link to="/pantry" className="block rounded-lg bg-green-800 py-2.5 text-center text-sm font-semibold text-green-100 transition hover:bg-green-700">
        Go to my pantry
      </Link>
    </AuthCard>
  );
}
