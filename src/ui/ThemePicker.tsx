import type { Theme } from '../authors/catalog.ts';
import { useT } from './i18n.ts';

interface Props {
  label: string;
  themes: readonly Theme[];
  /** `author/style` of the chosen theme. */
  value: string;
  onChange(key: string): void;
}

export const themeKey = (t: Theme) => `${t.author.id}/${t.style.id}`;

/**
 * Every theme for a medium as one radio group, in rows by who made it: FileArt's own, open-source
 * projects, then models. Arrow keys move through all of them in order.
 */
export function ThemePicker({ label, themes, value, onChange }: Props) {
  const { t, pick } = useT();
  const kinds = (['builtin', 'project', 'model'] as const).filter((k) => themes.some((th) => th.author.kind === k));
  const chosen = themes.find((th) => themeKey(th) === value);
  const move = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = themes.findIndex((th) => themeKey(th) === value);
    onChange(themeKey(themes[(i + step + themes.length) % themes.length]));
    const group = (e.currentTarget as HTMLElement).closest('.themes');
    requestAnimationFrame(() => group?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
  };
  const credit = chosen?.style.credit;
  return (
    <div class="themes" role="radiogroup" aria-label={label}>
      {kinds.map((kind) => (
        <div key={kind} class="theme-row">
          {kinds.length > 1 && <span class="theme-group">{t.groups[kind]}</span>}
          <div class="segmented">
            {themes
              .filter((th) => th.author.kind === kind)
              .map((th) => {
                const key = themeKey(th);
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={key === value}
                    tabIndex={key === value ? 0 : -1}
                    onClick={() => onChange(key)}
                    onKeyDown={move}
                  >
                    {pick(th.style.name)}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
      {credit && (
        <p class="credit">
          <a href={credit.url} target="_blank" rel="noreferrer">
            {t.credit(credit.name, credit.license)}
          </a>
        </p>
      )}
    </div>
  );
}
