import moment from 'moment';

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function formatDate(value) {
  if (!value) return '—';
  return moment(value).format('D MMM YYYY');
}

export function formatDateTime(value) {
  if (!value) return '—';
  return moment(value).format('D MMM YYYY, HH:mm');
}