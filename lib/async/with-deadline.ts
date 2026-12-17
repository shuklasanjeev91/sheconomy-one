/** Bound UI work even when a native transport, API, or storage promise never settles.
 * The original operation may continue; callers must ignore stale results.
 */
export const DEFAULT_UI_DEADLINE_MS = 12_000

export class RequestDeadlineError extends Error {
  constructor() {
    super('The request took too long. Please try again.')
    this.name = 'RequestDeadlineError'
  }
}

export async function withDeadline<T>(
  task: () => T | PromiseLike<T>,
  timeoutMs = DEFAULT_UI_DEADLINE_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new RequestDeadlineError()), timeoutMs)
    })
    return await Promise.race([Promise.resolve().then(task), deadline])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
