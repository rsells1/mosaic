import { base44 } from '@/api/base44Client';

export const listOf = (result) => (Array.isArray(result) ? result : result?.items || []);

export async function invoke(name, payload = {}) {
  const response = await base44.functions.invoke(name, payload);
  return response?.data ?? response;
}

export function errorMessage(error, fallback) {
  return error?.response?.data?.error || error?.message || fallback;
}

export async function fetchCreators() {
  return listOf(await base44.entities.Creator.filter({ active: true }, { sort: 'name', limit: 20 }));
}