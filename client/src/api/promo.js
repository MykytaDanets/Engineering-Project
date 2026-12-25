import api from './axios';

export const promoLink = (kind, id, query) =>
  api.getUri({ url: `/promo/go/${kind}/${id}`, params: query ? { q: query } : undefined });
