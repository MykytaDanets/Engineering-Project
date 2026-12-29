import { Link } from 'react-router-dom';
import AuthCard from '../components/AuthCard';

export default function NotFound() {
  return (
    <AuthCard title="Page not found" subtitle="The address may be mistyped, or the page has moved.">
      <Link to="/pantry" className="btn btn-primary btn-lg block">
        Go to my pantry
      </Link>
    </AuthCard>
  );
}
