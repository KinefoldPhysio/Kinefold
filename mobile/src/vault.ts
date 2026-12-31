// The session can exceed Keychain's practical item size. Commit the new
// manifest last so an interrupted token rotation never mixes two sessions.
type Store = {
  getItemAsync: (k: string) => Promise<string | null>
  setItemAsync: (k: string, v: string) => Promise<void>
  deleteItemAsync: (k: string) => Promise<void>
}
export function createVault(store: Store) {
  const pending = new Map<string, Promise<unknown>>()
  function serial<T>(key: string, work: () => Promise<T>): Promise<T> {
    const task = (pending.get(key) ?? Promise.resolve()).then(work, work)
    pending.set(key, task)
    const free = () => {
      if (pending.get(key) === task) pending.delete(key)
    }
    task.then(free, free)
    return task
  }
  async function manifest(key: string) {
    const meta = await store.getItemAsync(key)
    const match = /^([ab])-(\d{1,3})$/.exec(meta || '')
    return match ? { slot: match[1], size: Number(match[2]) } : null
  }
  const part = (k: string, s: string, i: number) => k + '.' + s + '.' + i
  async function clearParts(k: string, slot: string, size: number) {
    await Promise.all(
      Array.from({ length: size }, (_, i) => store.deleteItemAsync(part(k, slot, i))),
    )
  }
  return {
    getItem: (key: string) =>
      serial(key, async () => {
        const meta = await manifest(key)
        if (!meta) return null
        const parts = await Promise.all(
          Array.from({ length: meta.size }, (_, i) => store.getItemAsync(part(key, meta.slot, i))),
        )
        return parts.includes(null) ? null : parts.join('')
      }),
    setItem: (key: string, value: string) =>
      serial(key, async () => {
        const prior = await manifest(key)
        const slot = prior?.slot === 'a' ? 'b' : 'a'
        const parts = value.match(/[\s\S]{1,450}/gu) ?? ['']
        if (parts.length > 999) throw Error('This session cannot be stored on this device.')
        try {
          for (const [i, chunk] of parts.entries())
            await store.setItemAsync(part(key, slot, i), chunk)
          await store.setItemAsync(key, slot + '-' + parts.length)
        } catch (error) {
          await clearParts(key, slot, parts.length).catch(() => {})
          throw error
        }
        if (prior) await clearParts(key, prior.slot, prior.size).catch(() => {})
      }),
    removeItem: (key: string) =>
      serial(key, async () => {
        const prior = await manifest(key)
        await store.deleteItemAsync(key)
        if (prior) await clearParts(key, prior.slot, prior.size)
      }),
  }
}
