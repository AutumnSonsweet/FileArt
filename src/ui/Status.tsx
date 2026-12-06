import { useT } from './i18n.ts';

export function Pending({ label, progress }: { label: string; progress: number }) {
  const pct = Math.round(progress * 100);
  return (
    <div class="pending" role="status">
      <div class="bar">
        <i style={{ width: `${Math.max(4, pct)}%` }} />
      </div>
      <span>
        {label}
        {pct > 0 ? ` ${pct}%` : ''}
      </span>
    </div>
  );
}

export function Failed({ message }: { message: string }) {
  const { t } = useT();
  return (
    <div class="failed" role="alert">
      {t.failed(message)}
    </div>
  );
}
