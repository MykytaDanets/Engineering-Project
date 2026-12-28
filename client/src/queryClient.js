import { QueryClient } from '@tanstack/react-query';
import { ONE_HOUR } from './constants';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: ONE_HOUR } },
});

//recipes too: the server scores the last search again, without a new Spoonacular search
export function pantryChanged() {
  queryClient.invalidateQueries({ queryKey: ['pantry'] });
  queryClient.invalidateQueries({ queryKey: ['recipes'] });
}
