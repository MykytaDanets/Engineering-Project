import { Link } from 'react-router-dom';
import { usePlan } from '../hooks/usePlan';

export default function AdSlot() {
  const { data: plan } = usePlan();
  if (plan?.plan !== 'free') return null;

  return (
    <aside aria-label="Advertisement" className="rounded-xl border border-dashed border-gray-700 bg-gray-900 px-4 py-3">
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>Ad</span>
        <Link to="/pricing" className="hover:text-gray-100">
          Remove ads
        </Link>
      </div>
      <p className="py-5 text-center text-sm font-semibold text-gray-400">Your ad could be here</p>
    </aside>
  );
}
