export default function InputField({ label, id, error, ...props }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-gray-300">
        {label}
      </label>
      <input
        id={id}
        className={`rounded-lg border bg-gray-800 px-3 py-2 text-sm text-gray-100 outline-none transition focus:ring-2 focus:ring-green-700 ${
          error ? 'border-red-500' : 'border-gray-700'
        }`}
        {...props}
      />
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
