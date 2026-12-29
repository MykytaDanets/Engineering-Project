import { useLayoutEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getRecipeInfo } from '../api/recipes';
import { ONE_HOUR } from '../constants';
import { promoLink } from '../api/promo';
import BuyMissing from './BuyMissing';
import RecipeActions from './RecipeActions';

export default function RecipeModal({ recipeId, missing, onClose }) {
  const dialog = useRef(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['recipe-info', recipeId],
    queryFn: () => getRecipeInfo(recipeId),
    staleTime: ONE_HOUR,
  });

  //the browser keeps the focus inside and gives it back on close(). A layout effect, so that happens while the dialog is still on the page
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={data?.title ?? 'Recipe'}
      className="card m-auto w-[calc(100%-1.5rem)] max-w-lg max-h-[90dvh] overflow-y-auto text-inherit shadow-2xl backdrop:bg-black/70"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 rounded-full bg-gray-800 h-9 w-9 text-gray-400 hover:bg-gray-700 hover:text-gray-100 transition"
        >
          ✕
        </button>

        {isLoading && <div className="flex items-center justify-center p-16 text-gray-500 text-sm">Loading recipe…</div>}

        {isError && <div className="p-8 text-center text-sm text-red-400">Could not load recipe details.</div>}

        {data && (
          <>
            {data.image && <img src={data.image} alt={data.title} className="w-full h-52 object-cover rounded-t-2xl" />}
            <div className="p-5 sm:p-6 flex flex-col gap-4">
              <div className="pr-8">
                {data.sponsor && <p className="mb-1 text-xs text-gray-500">Sponsored by {data.sponsor}</p>}
                <h2 className="text-xl font-bold text-gray-100">{data.title}</h2>
                <div className="mt-1 flex gap-4 text-xs text-gray-500">
                  {data.readyInMinutes && <span>{data.readyInMinutes} min</span>}
                  {data.servings && <span>{data.servings} servings</span>}
                </div>
              </div>

              {data.summary && <p className="text-sm text-gray-400 leading-relaxed line-clamp-4">{data.summary}</p>}

              {data.ingredients?.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Ingredients</h3>
                  <ul className="flex flex-col gap-1">
                    {data.ingredients.map((ing, i) => (
                      <li key={i} className="text-sm text-gray-300">
                        • {ing}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <BuyMissing names={missing} partners={data.partners} />

              {data.instructions && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Instructions</h3>
                  <p className="text-sm text-gray-400 leading-relaxed whitespace-pre-line">{data.instructions}</p>
                </div>
              )}

              <RecipeActions recipe={data} />

              {data.sponsor && (
                <a
                  href={promoLink('sponsored', data.id)}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  className="btn btn-secondary btn-lg mt-2 block font-semibold"
                >
                  Visit {data.sponsor} ↗
                </a>
              )}

              {data.sourceUrl && (
                <a href={data.sourceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-lg mt-2 block">
                  View full recipe ↗
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
