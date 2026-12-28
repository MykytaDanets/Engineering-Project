import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import NavBar from '../components/NavBar';
import ItemForm from '../components/ItemForm';
import ExpiryAlert from '../components/ExpiryAlert';
import AdSlot from '../components/AdSlot';
import { useAuth } from '../context/AuthContext';
import { useOnline } from '../hooks/useOnline';
import { getPantryItems, addPantryItem, updatePantryItem, deletePantryItem } from '../api/pantry';
import { cachedFetch } from '../offline/cache';
import { db } from '../offline/db';
import { formatQuantity, capitalize, daysUntil } from '../utils/format';

const pendingPantryItems = (userId) =>
  db.outbox.where('userId').equals(userId).toArray()
    .then((rows) => rows.filter((r) => r.op.type === 'toPantry').flatMap((r) => r.op.items.filter((i) => i.add)));

const expiryTime = (item) => (item.expiryDate ? new Date(item.expiryDate).getTime() : Infinity);

function groupByCategory(items) {
  const groups = items.reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {});
  Object.values(groups).forEach((list) => list.sort((a, b) => expiryTime(a) - expiryTime(b)));
  return groups;
}

function ExpiryBadge({ date }) {
  if (!date) return null;
  const days = daysUntil(date);
  const [text, color] =
    days < 0 ? ['Expired', 'bg-red-900/50 text-red-500'] :
    days === 0 ? ['Expires today', 'bg-red-900/50 text-red-500'] :
    days <= 3 ? [`${days}d left`, 'bg-yellow-900/50 text-yellow-600'] :
                [new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' }), 'bg-gray-800 text-gray-500'];
  return <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${color}`}>{text}</span>;
}

export default function Pantry() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const online = useOnline();

  const [showAdd, setShowAdd] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const { data: items = [], isLoading, isError } = useQuery({
    queryKey: ['pantry'],
    queryFn: () => cachedFetch(`pantry:${user.id}`, getPantryItems),
    networkMode: 'always',
  });
  const pending = useLiveQuery(() => pendingPantryItems(user.id), [user.id], []);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['pantry'] });

  const addMutation = useMutation({
    mutationFn: addPantryItem,
    onSuccess: () => { invalidate(); setShowAdd(false); },
  });

  const editMutation = useMutation({
    mutationFn: ({ id, data }) => updatePantryItem(id, data),
    onSuccess: () => { invalidate(); setEditingItem(null); },
  });

  const deleteMutation = useMutation({
    mutationFn: deletePantryItem,
    onSuccess: invalidate,
  });

  const grouped = groupByCategory(items);

  return (
    <div className="min-h-screen bg-gray-950">
      <NavBar />

      <main className="mx-auto max-w-2xl px-4 pt-6 pb-28 sm:px-6 sm:pb-6 flex flex-col gap-6">

        {!online ? (
          <p className="rounded-lg border border-yellow-900 bg-yellow-950/40 px-3 py-2 text-xs text-yellow-500">
            Offline – showing the pantry saved on this device. You can edit it again when you’re back online.
          </p>
        ) : showAdd ? (
          <div className="rounded-2xl bg-gray-900 border border-gray-800 p-5">
            <h2 className="text-sm font-semibold text-gray-300 mb-4">New ingredient</h2>
            <ItemForm
              onSubmit={(data) => addMutation.mutate(data)}
              onCancel={() => setShowAdd(false)}
              loading={addMutation.isPending}
            />
            {addMutation.isError && (
              <p className="mt-2 text-xs text-red-400">{addMutation.error?.response?.data?.message || 'Failed to add item'}</p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-2 rounded-xl bg-green-800 px-5 py-2.5 text-sm font-semibold text-green-100 hover:bg-green-700 w-fit transition"
            >
              <span className="text-base leading-none">+</span> Add ingredient
            </button>
            <Link
              to="/scan"
              className="rounded-xl border border-gray-700 px-5 py-2.5 text-sm font-semibold text-gray-300 hover:bg-gray-800 transition"
            >
              Scan receipt
            </Link>
          </div>
        )}

        {isLoading && (
          <p className="text-sm text-gray-500 text-center py-8">Loading pantry…</p>
        )}

        {isError && (
          <p className="text-sm text-red-400 text-center py-8">Failed to load pantry. Check your connection.</p>
        )}

        {deleteMutation.isError && (
          <p className="text-sm text-red-400">{deleteMutation.error?.response?.data?.message || 'Failed to remove the item'}</p>
        )}

        <ExpiryAlert items={items} readOnly={!online} />

        {pending.length > 0 && (
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-yellow-600 mb-2 px-1">
              From your shopping list · {online ? 'syncing…' : 'added when you’re back online'}
            </h2>
            <div className="flex flex-col gap-2">
              {pending.map((item) => (
                <div key={item.id} className="rounded-xl bg-gray-900 border border-dashed border-gray-700 px-4 py-3">
                  <span className="text-sm font-medium text-gray-300">{capitalize(item.name)}</span>
                  <span className="ml-2 text-sm text-gray-500">{formatQuantity(item.quantity, item.unit)}</span>
                  <ExpiryBadge date={item.expiryDate} />
                </div>
              ))}
            </div>
          </section>
        )}

        {!isLoading && !isError && items.length === 0 && !pending.length && (
          <div className="rounded-2xl bg-gray-900 border border-gray-800 p-10 text-center">
            <p className="font-medium text-gray-300">Your pantry is empty</p>
            <p className="text-sm mt-1 text-gray-500">Add your first ingredient above</p>
          </div>
        )}

        {Object.entries(grouped).map(([category, catItems]) => (
          <section key={category}>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2 px-1">
              {category}
            </h2>
            <div className="flex flex-col gap-2">
              {catItems.map((item) => (
                <div key={item._id}>
                  {editingItem?._id === item._id ? (
                    <div className="rounded-xl bg-gray-900 border border-gray-700 p-4">
                      <ItemForm
                        initial={{
                          name: item.name,
                          quantity: String(item.quantity),
                          unit: item.unit,
                          category: item.category,
                          expiryDate: item.expiryDate ? item.expiryDate.slice(0, 10) : '',
                        }}
                        onSubmit={(data) => editMutation.mutate({ id: item._id, data })}
                        onCancel={() => setEditingItem(null)}
                        loading={editMutation.isPending}
                      />
                      {editMutation.isError && (
                        <p className="mt-2 text-xs text-red-400">{editMutation.error?.response?.data?.message || 'Failed to save changes'}</p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-900 border border-gray-800 px-4 py-3 hover:border-gray-700 transition">
                      <div className="min-w-0 break-words">
                        <span className="text-sm font-medium text-gray-100">{capitalize(item.name)}</span>
                        <span className="ml-2 text-sm text-gray-500">{formatQuantity(item.quantity, item.unit)}</span>
                        <ExpiryBadge date={item.expiryDate} />
                      </div>
                      {online && <div className="flex shrink-0 gap-2">
                        <button
                          onClick={() => { setShowAdd(false); editMutation.reset(); setEditingItem(item); }}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-gray-400 border border-gray-700 hover:bg-gray-800 transition"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => deleteMutation.mutate(item._id)}
                          disabled={deleteMutation.isPending}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-red-400 border border-red-900 hover:bg-red-950 disabled:opacity-50 transition"
                        >
                          Remove
                        </button>
                      </div>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}

        <AdSlot />
      </main>
    </div>
  );
}
