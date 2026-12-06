import { useEffect, useState } from 'preact/hooks';
import { Cancelled, type Session } from '../app/client.ts';
import type { RenderRequest, Work } from '../app/protocol.ts';

export { Store, useStore } from './store.ts';

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** File name without its extension, for download names. */
export function stem(name: string): string {
  const dot = name.lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name) || 'file';
}

export function download(data: BlobPart, type: string, name: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface WorkState {
  work: Work | null;
  progress: number;
  error: string | null;
}

/** Ask the session for a work and follow it until it is ready. */
export function useWork(session: Session, req: RenderRequest): WorkState {
  const key = `${req.medium}/${req.author}/${req.style}`;
  const [state, setState] = useState<WorkState & { key: string }>({ key, work: null, progress: 0, error: null });

  useEffect(() => {
    let live = true;
    setState({ key, work: null, progress: 0, error: null });
    session
      .render(req, (progress) => live && setState((s) => (s.key === key && !s.work ? { ...s, progress } : s)))
      .then((work) => live && setState({ key, work, progress: 1, error: null }))
      .catch((err: unknown) => {
        if (live && !(err instanceof Cancelled)) setState({ key, work: null, progress: 0, error: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      live = false;
    };
    // `key` covers every field of `req`.
  }, [session, key]);

  return state.key === key ? state : { work: null, progress: 0, error: null };
}
