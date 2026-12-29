import { useState } from 'react';
import { CATEGORIES, UNITS } from '../constants';

const EMPTY = { name: '', quantity: '', unit: 'pcs', category: CATEGORIES[0], expiryDate: '' };

export default function ItemForm({ initial, onSubmit, onCancel, loading }) {
  const [form, setForm] = useState(initial ?? EMPTY);
  const [errors, setErrors] = useState({});

  function validate() {
    const validationErrors = {};
    if (!form.name.trim()) validationErrors.name = 'Name is required';
    if (form.quantity === '' || isNaN(Number(form.quantity)) || Number(form.quantity) < 0)
      validationErrors.quantity = 'Enter a valid quantity';
    return validationErrors;
  }

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    const fieldErrors = validate();
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      return;
    }
    onSubmit({ ...form, quantity: Number(form.quantity) });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-400">Ingredient name</label>
          <input
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="e.g. Milk"
            maxLength={100}
            className={`input ${errors.name ? 'border-red-500' : ''}`}
          />
          {errors.name && <p className="text-xs text-red-400">{errors.name}</p>}
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-400">Quantity</label>
          <input
            name="quantity"
            type="number"
            min="0"
            step="0.1"
            value={form.quantity}
            onChange={handleChange}
            placeholder="0"
            className={`input ${errors.quantity ? 'border-red-500' : ''}`}
          />
          {errors.quantity && <p className="text-xs text-red-400">{errors.quantity}</p>}
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-400">Unit</label>
          <select name="unit" value={form.unit} onChange={handleChange} className="input">
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </div>

        <div className="col-span-2 flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-400">Category</label>
          <select name="category" value={form.category} onChange={handleChange} className="input">
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="col-span-2 flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-400">
            Expiry date <span className="text-gray-500">(optional)</span>
          </label>
          <input name="expiryDate" type="date" value={form.expiryDate} onChange={handleChange} className="input" />
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={loading} className="btn btn-primary flex-1">
          {loading ? 'Saving…' : initial ? 'Save changes' : 'Add ingredient'}
        </button>
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
      </div>
    </form>
  );
}
