import { promoLink } from '../api/promo';

export default function BuyMissing({ names, partners }) {
  if (!names?.length || !partners?.length) return null;

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Order what’s missing</h3>
      <ul className="flex flex-col divide-y divide-gray-800">
        {names.map((name) => (
          <li key={name} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0 truncate text-sm text-gray-300">{name}</span>
            <span className="flex shrink-0 gap-2">
              {partners.map((p) => (
                <a
                  key={p.id}
                  href={promoLink('partner', p.id, name)}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  className="rounded-lg border border-gray-700 px-3 py-1.5 text-xs text-gray-300 hover:bg-gray-800 transition"
                >
                  {p.name} ↗
                </a>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-gray-500">Partner links – we may earn a commission if you buy.</p>
    </div>
  );
}
