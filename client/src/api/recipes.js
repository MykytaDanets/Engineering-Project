import api from './axios';

export const getRecipes = () => api.get('/recipes').then((r) => r.data);
export const searchRecipes = () => api.get('/recipes', { params: { fresh: 1 } }).then((r) => r.data);
export const getRecipeInfo = (id) => api.get(`/recipes/${id}/info`).then((r) => r.data);
export const cookRecipe = (id, servings) => api.post(`/recipes/${id}/cook`, { servings }).then((r) => r.data);
