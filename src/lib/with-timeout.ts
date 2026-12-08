/**
 * Rejects if the promise has not settled within `ms`. A request that never
 * answers (seen on a computer whose tab had slept: the card stayed on
 * "loading" for good) then ends in a clear failure the screen can handle.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Runs `load` with a time limit, and once more if the first try fails or hangs. */
export async function withOneRetry<T>(load: () => Promise<T>, ms: number): Promise<T> {
  try {
    return await withTimeout(load(), ms);
  } catch {
    return withTimeout(load(), ms);
  }
}
