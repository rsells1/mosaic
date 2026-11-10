import { base44 } from '@/api/base44Client';

export const listOf = (result) => (Array.isArray(result) ? result : result?.items || []);

export async function invoke(name, payload = {}) {
  const response = await base44.functions.invoke(name, payload);
  return response?.data ?? response;
}

export function errorMessage(error, fallback) {
  return error?.response?.data?.error || error?.message || fallback;
}

export async function fetchCreators({ limit = 200 } = {}) {
  return listOf(await base44.entities.Creator.filter({ active: true }, { sort: 'name', limit }));
}

export async function fetchFavorites() {
  const rows = listOf(
    await base44.entities.CreatorFavorite.list({ sort: '-created_date', limit: 200 })
  );
  return rows.map((row) => row.creator_id).filter(Boolean);
}

export async function toggleFavorite(creatorId, isFavorite) {
  if (isFavorite) {
    const rows = listOf(await base44.entities.CreatorFavorite.filter({ creator_id: creatorId }));
    await Promise.all(rows.map((row) => base44.entities.CreatorFavorite.delete(row.id)));
    return false;
  }
  await base44.entities.CreatorFavorite.create({ creator_id: creatorId });
  return true;
}

export async function fetchTemplates({ limit = 40 } = {}) {
  return listOf(
    await base44.entities.UgcTemplate.filter({ active: true }, { sort: 'created_date', limit })
  );
}

export async function fetchBrands() {
  return listOf(await base44.entities.Brand.list({ sort: '-created_date', limit: 50 }));
}