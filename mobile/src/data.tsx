import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useRef,
  useCallback,
  useEffect,
} from 'react'
import { openDialog } from './dialog-actions'
import { useNavigation, usePreventRemove } from '@react-navigation/native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Crypto from 'expo-crypto'
import { permissions } from '../../src/lib/roles.js'
import { dateKey } from '../../src/lib/dates.js'
import { api, ApiError, type Request } from './auth'
import type { Nav, Access, Records, Row } from './types'
import { buzz } from './palette'
export type SpaceValue = Access & {
  rights: ReturnType<typeof permissions>
  today: string
  zone: string
  email: string
  signOut: () => void
  lock: boolean
  toggleLock: () => Promise<void>
  expire: (status: number) => void
}
export const Space = createContext<SpaceValue | null>(null)
export function useSpace() {
  const value = useContext(Space)
  if (!value) throw Error('Clinic unavailable')
  return value
}
export function useNav() {
  return useNavigation<Nav>()
}
export function useRead<T = any>(path: string | null, stale = 30000, keepPrevious = false) {
  const { member, expire } = useSpace()
  const scope = [member.id, member.org_id, member.job, member.prescribe].join(':')
  const result = useQuery<T, Error>({
    queryKey: [path, scope],
    placeholderData: keepPrevious ? (old: any) => old : undefined,
    enabled: !!path,
    staleTime: stale,
    gcTime:
      path?.includes('view=chart') || path?.includes('view=visit') || path?.includes('/inbox/')
        ? 0
        : 120000,
    queryFn: async ({ signal }) => {
      try {
        return await api<T>(member.id, path!, { signal })
      } catch (e) {
        if (e instanceof ApiError) expire(e.status)
        throw e
      }
    },
  })
  // A previously visible chart is no longer usable after an access denial.
  if (result.error instanceof ApiError && [401, 403, 404, 423, 428].includes(result.error.status))
    return { ...result, data: undefined }
  return result
}
export const useChart = (id: string) => useRead<Records>('/records?view=chart&patient=' + id)
export function usePeople(path = '/records') {
  const query = useRead<Records>(path)
  const people = useMemo(() => new Map(query.data?.patients.map((p) => [p.id, p])), [query.data])
  return { ...query, people }
}
export function useRefresh(...queries: { refetch: () => Promise<unknown> }[]) {
  const [refreshing, set] = useState(false)
  return {
    refreshing,
    onRefresh: () => {
      set(true)
      void Promise.allSettled(queries.map((q) => q.refetch())).finally(() => set(false))
    },
  }
}
export function useSave() {
  const { member, expire } = useSpace()
  const client = useQueryClient()
  const [busy, set] = useState(false)
  const [error, warn] = useState('')
  const working = useRef(false)
  const attempt = useRef({ request: '', id: '' })
  async function save(
    path: string,
    body: unknown,
    method: Request['method'] = 'POST',
    after?: (data: any) => void,
  ) {
    if (working.current) return
    working.current = true
    set(true)
    warn('')
    try {
      const request = JSON.stringify([method, path, body])
      if (attempt.current.request !== request)
        attempt.current = { request, id: Crypto.randomUUID() }
      const result = await api(member.id, path, { method, body, attempt: attempt.current.id })
      attempt.current = { request: '', id: '' }
      if (client.isMutating() === 0)
        void client.invalidateQueries({
          predicate: (q) =>
            q.queryKey[0] !== '/access' ||
            /^\/(practice|members|agreements|invitations)/.test(path),
        })
      buzz(true)
      after?.(result)
      return result
    } catch (e) {
      if (e instanceof ApiError) expire(e.status)
      warn(e instanceof Error ? e.message : 'Could not save. Try again.')
    } finally {
      working.current = false
      set(false)
    }
  }
  return { busy, error, warn, save }
}
export function useGuard(dirty: boolean, busy = false) {
  const nav = useNav()
  const [done, finish] = useState<null | (() => void)>(null)
  usePreventRemove((dirty || busy) && !done, ({ data }) => {
    if (!busy)
      openDialog({
        title: 'Discard changes?',
        message: 'Your unsaved changes will be lost.',
        cancelLabel: 'Keep editing',
        confirmLabel: 'Discard',
        destructive: true,
        onConfirm: () => nav.dispatch(data.action),
      })
  })
  useEffect(() => {
    if (done) done()
  }, [done])
  return useCallback((fn?: () => void) => finish(() => fn || (() => nav.goBack())), [nav])
}
export function useDraft<T extends Row>(initial: T | (() => T)) {
  const [form, set] = useState<T>(initial)
  const [dirty, mark] = useState(false)
  const action = useSave()
  const done = useGuard(dirty, action.busy)
  const update = useCallback((fields: Partial<T>) => {
    mark(true)
    set((v) => ({ ...v, ...fields }))
  }, [])
  const field = (key: keyof T) => ({
    value: String(form[key] ?? ''),
    onChangeText: (v: string) => update({ [key]: v } as Partial<T>),
  })
  return { form, field, update, done, dirty, ...action }
}
export function useToday(zone: string) {
  const [today, set] = useState(() => dateKey(new Date(), zone))
  useEffect(() => {
    const update = () => set(dateKey(new Date(), zone))
    const sync = setTimeout(update, 0)
    const timer = setInterval(update, 30000)
    return () => {
      clearTimeout(sync)
      clearInterval(timer)
    }
  }, [zone])
  return today
}
