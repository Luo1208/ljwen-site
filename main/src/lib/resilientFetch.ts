// Bounded-concurrency fetch helper with full-body retry to survive transient
// cross-border HTTP/2 stream resets (net::ERR_HTTP2_PROTOCOL_ERROR) without
// blasting 20+ large binary streams onto one TCP connection at once.

const MAX_CONCURRENT = 4;
let activeCount = 0;
const waitQueue: Array<() => void> = [];

function acquireSlot(): Promise<void> {
  if (activeCount < MAX_CONCURRENT) {
    activeCount += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    waitQueue.push(() => {
      activeCount += 1;
      resolve();
    });
  });
}

function releaseSlot(): void {
  activeCount = Math.max(0, activeCount - 1);
  const next = waitQueue.shift();
  if (next) next();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function runResilientQueued<T>(
  task: (attempt: number) => Promise<T>,
  opts: { attempts?: number; onRetry?: (attempt: number) => void } = {},
): Promise<T> {
  const maxAttempts = opts.attempts ?? 3;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    await acquireSlot();
    try {
      return await task(attempt);
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        opts.onRetry?.(attempt);
      }
    } finally {
      releaseSlot();
    }
    if (attempt < maxAttempts) {
      await sleep(attempt === 1 ? 350 : 1000);
    }
  }
  throw lastError;
}

export function fetchBlobResilient(url: string, attempts = 3): Promise<Blob> {
  return runResilientQueued(
    async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch ${url} (${res.status})`);
      return await res.blob();
    },
    { attempts },
  );
}
