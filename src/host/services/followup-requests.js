// Shared by the browser and Host. A single closed tab must not cancel a
// generation that is still being displayed by another consumer.
export function shareSuggestion(pending, key, signal, run) {
  signal?.throwIfAborted()
  let job = pending.get(key)
  if (!job) {
    const controller = new AbortController()
    job = { controller, users: 0 }
    pending.set(key, job)
    job.promise = Promise.resolve().then(() => {
      controller.signal.throwIfAborted()
      return run(controller.signal)
    }).finally(() => {
      if (pending.get(key) === job) pending.delete(key)
    })
  }
  job.users++
  return new Promise((resolve, reject) => {
    const leave = () => {
      if (--job.users === 0 && pending.get(key) === job) {
        pending.delete(key)
        job.controller.abort()
      }
      reject(signal.reason)
    }
    signal?.addEventListener('abort', leave, { once: true })
    job.promise.then(resolve, reject).finally(() => signal?.removeEventListener('abort', leave))
  })
}
