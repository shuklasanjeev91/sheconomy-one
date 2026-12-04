import AsyncStorage from '@react-native-async-storage/async-storage'
import { usePathname } from 'one'
import { useEffect, useMemo, useRef } from 'react'
import { Platform } from 'react-native'

import { supabase, type Json } from '~/lib/supabase'
import { useSupabase } from '~/providers/SupabaseProvider'

const SESSION_KEY = 'sheconomy:analytics-session'
const DEVICE_KEY = 'sheconomy:analytics-device'
const HEARTBEAT_MS = 45_000

async function getStableId(key: string, prefix: string) {
  const existing = await AsyncStorage.getItem(key)
  if (existing) return existing

  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`

  await AsyncStorage.setItem(key, id)
  return id
}

function getPageName(pathname: string) {
  const [first, second] = pathname.split('/').filter(Boolean)
  if (!first) return 'home'
  if (first === 'admin' && second) return `admin:${second}`
  if (first === 'admin') return 'admin:dashboard'
  return first
}

export function AppUsageTracker() {
  const pathname = usePathname()
  const { user, isLoading } = useSupabase()
  const presenceIdRef = useRef<string | null>(null)

  const page = useMemo(() => getPageName(pathname), [pathname])

  useEffect(() => {
    if (isLoading) return

    let active = true
    let timer: ReturnType<typeof setInterval> | null = null

    async function writePresence() {
      const [sessionId, deviceId] = await Promise.all([
        getStableId(SESSION_KEY, 'session'),
        getStableId(DEVICE_KEY, 'device'),
      ])

      if (!active) return

      const now = new Date().toISOString()
      // actor_id (= coalesce(user_id::text, device_id)) and is_guest are GENERATED ALWAYS.
      // Unique on (actor_id, page) — upsert so path changes / remounts never 409.
      const payload = {
        device_id: deviceId,
        last_seen: now,
        page,
        path: pathname,
        query: {
          platform: Platform.OS,
          tracked_by: 'AppUsageTracker',
        } as Json,
        session_id: sessionId,
        user_id: user?.id ?? null,
      }

      const { data, error } = await supabase
        .from('page_presence')
        .upsert(payload, { onConflict: 'actor_id,page' })
        .select('id')
        .maybeSingle()

      if (!error && data?.id) {
        presenceIdRef.current = data.id
      } else if (error && presenceIdRef.current) {
        await supabase
          .from('page_presence')
          .update({
            device_id: payload.device_id,
            last_seen: payload.last_seen,
            path: payload.path,
            query: payload.query,
            session_id: payload.session_id,
            user_id: payload.user_id,
          })
          .eq('id', presenceIdRef.current)
      }

      if (user?.id) {
        await supabase.from('profiles').update({ is_online: true, last_seen: now }).eq('id', user.id)
      }
    }

    void writePresence()
    timer = setInterval(() => {
      void writePresence()
    }, HEARTBEAT_MS)

    return () => {
      active = false
      if (timer) clearInterval(timer)
    }
  }, [isLoading, page, pathname, user?.id])

  return null
}
