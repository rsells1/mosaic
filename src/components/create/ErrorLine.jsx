import { AlertTriangle } from 'lucide-react';

export default function ErrorLine({ text }) {
  if (!text) return null;
  return (
    <p className="flex items-start gap-2 rounded-card bg-coral-soft p-3 t-body-sm text-ink">
      <AlertTriangle size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-danger" />
      {text}
    </p>
  );
}