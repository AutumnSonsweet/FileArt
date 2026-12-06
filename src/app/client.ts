/**
 * The page's side of the worker protocol. Music renders in its own worker so a long render
 * never holds up a picture or a text; asking a lane for new work while it is busy restarts
 * that lane, which is how a superseded render is cancelled.
 */

import type { Medium } from '../core/types.ts';
import type { FileSummary, FromWorker, RenderRequest, ToWorker, Work } from './protocol.ts';

export class Cancelled extends Error {
  constructor() {
    super('Cancelled');
  }
}

type Waiter = { resolve(value: unknown): void; reject(err: Error): void; progress?: (value: number) => void };
type Message = ToWorker extends infer T ? (T extends ToWorker ? Omit<T, 'id'> : never) : never;

class Lane {
  private worker: Worker | null = null;
  private loaded: Promise<FileSummary> | null = null;
  private waiters = new Map<number, Waiter>();
  private busy = 0;
  private next = 1;
  private file: Blob;
  private restore: boolean;
  private plain = false;

  constructor(file: Blob, restore: boolean) {
    this.file = file;
    this.restore = restore;
  }

  /** From now on load this file as it is, in place of the work it was read back from. */
  settle(file: Blob): void {
    this.file = file;
    this.restore = false;
    this.plain = true;
  }

  load(): Promise<FileSummary> {
    if (!this.loaded) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => this.receive(data);
      this.worker.onerror = (e) => this.reset(new Error(e.message || 'Worker failed'));
      this.loaded = this.send({ type: 'load', file: this.file, restore: this.restore, plain: this.plain }) as Promise<FileSummary>;
    }
    return this.loaded;
  }

  async render(req: RenderRequest, progress?: (value: number) => void): Promise<Work> {
    if (this.busy) this.stop();
    await this.load();
    const id = this.next;
    this.busy = id;
    try {
      return (await this.send({ type: 'render', ...req }, progress)) as Work;
    } finally {
      if (this.busy === id) this.busy = 0;
    }
  }

  stop(): void {
    this.reset(new Cancelled());
  }

  /** Drop the worker and everything waiting on it; the next request starts a fresh one. */
  private reset(err: Error): void {
    this.worker?.terminate();
    this.worker = null;
    this.loaded = null;
    this.busy = 0;
    for (const w of this.waiters.values()) w.reject(err);
    this.waiters.clear();
  }

  private send(message: Message, progress?: (value: number) => void): Promise<unknown> {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiters.set(id, { resolve, reject, progress });
      this.worker!.postMessage({ ...message, id } as ToWorker);
    });
  }

  private receive(msg: FromWorker): void {
    const waiter = this.waiters.get(msg.id);
    if (!waiter) return;
    if (msg.type === 'progress') {
      waiter.progress?.(msg.value);
      return;
    }
    this.waiters.delete(msg.id);
    if (msg.type === 'error') waiter.reject(new Error(msg.message));
    else waiter.resolve(msg.type === 'loaded' ? msg.summary : msg.work);
  }
}

interface Job {
  work: Promise<Work>;
  progress: number;
  listeners: Set<(value: number) => void>;
}

/** One open file: its summary, and every work asked of it so far. */
export class Session {
  readonly summary: Promise<FileSummary>;
  private readonly lanes: Record<'music' | 'still', Lane>;
  private readonly jobs = new Map<string, Job>();
  /** The file as opened, which may be a work to read back rather than the file itself. */
  readonly file: Blob;

  /** With `restore`, the file must be a work to read back, and the summary fails otherwise. */
  constructor(file: Blob, restore = false) {
    this.file = file;
    this.lanes = { music: new Lane(file, restore), still: new Lane(file, restore) };
    this.summary = this.lanes.still.load();
    // A work is read back once: the music lane, and either lane when it restarts, gets the file.
    this.summary.then(
      ({ restored }) => {
        if (!restored) return;
        const back = new Blob([restored.bytes as Uint8Array<ArrayBuffer>]);
        for (const lane of Object.values(this.lanes)) lane.settle(back);
      },
      () => {},
    );
  }

  /**
   * The work for a request, rendered once and then cached. `progress` hears 0..1 while it
   * renders, including when an earlier caller started the render.
   */
  render(req: RenderRequest, progress?: (value: number) => void): Promise<Work> {
    const key = `${req.medium}/${req.author}/${req.style}`;
    let job = this.jobs.get(key);
    if (!job) this.jobs.set(key, (job = this.start(key, req)));
    if (progress) {
      job.listeners.add(progress);
      progress(job.progress);
    }
    return job.work;
  }

  private start(key: string, req: RenderRequest): Job {
    const job = { progress: 0, listeners: new Set<(value: number) => void>() };
    const work = this.lane(req.medium).render(req, (value) => {
      job.progress = value;
      for (const fn of job.listeners) fn(value);
    });
    work.then(
      () => job.listeners.clear(),
      () => {
        if (this.jobs.get(key)?.work === work) this.jobs.delete(key);
      },
    );
    return Object.assign(job, { work });
  }

  close(): void {
    this.lanes.music.stop();
    this.lanes.still.stop();
  }

  private lane(medium: Medium): Lane {
    return medium === 'music' ? this.lanes.music : this.lanes.still;
  }
}
