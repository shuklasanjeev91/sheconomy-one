import { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'

import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'
import { PageCenter } from '~/components/layout'
import { Button, Icons, Text, YStack } from '~/components/ui'
import {
  authenticateWithBiometrics,
  getBiometricCapability,
  markBiometricUnlocked,
  shouldRequireBiometricUnlock,
} from '~/features/auth/services/biometric-unlock'
import { useAuth } from '~/hooks/useAuth'
import { useSupabase } from '~/providers/SupabaseProvider'
import { developerErrorText } from '~/lib/errors/user-facing'
import { useAppUi } from '~/lib/theme/useAppUi'

/**
 * Blocks the app shell until biometric / device passcode succeeds when
 * the user enabled unlock and a remembered session exists.
 */
export function BiometricUnlockGate({ children }: { children: React.ReactNode }) {
  const ui = useAppUi()
  const { session, isLoading } = useSupabase()
  const { signOutLocal } = useAuth()
  const [checking, setChecking] = useState(false)
  const [locked, setLocked] = useState(false)
  const [label, setLabel] = useState('Biometrics')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const evaluate = useCallback(async () => {
    if (Platform.OS === 'web') {
      setChecking(false)
      setLocked(false)
      return
    }
    if (isLoading) return

    setChecking(true)
    const cap = await getBiometricCapability()
    setLabel(cap.label)
    const need = await shouldRequireBiometricUnlock(!!session?.user)
    setLocked(need)
    setChecking(false)
    if (need) {
      const result = await authenticateWithBiometrics(`Unlock SHEconomy with ${cap.label}`)
      if (result.success) setLocked(false)
      else setError(result.error)
    }
  }, [isLoading, session?.user])

  useEffect(() => {
    void evaluate()
  }, [evaluate])

  useEffect(() => {
    if (!session?.user) {
      void markBiometricUnlocked(false)
      setLocked(false)
    }
  }, [session?.user])

  if (Platform.OS === 'web') return <>{children}</>
  if (locked && (checking || busy)) {
    return <SoftLoadFallback />
  }
  if (!locked) return <>{children}</>

  return (
    <PageCenter>
      <YStack alignItems="center" gap="$4" padding="$5" maxWidth={360}>
        <Icons.Fingerprint size={40} color={ui.brand} />
        <Text fontSize={20} fontWeight="800" color={ui.text} textAlign="center">
          Unlock SHEconomy
        </Text>
        <Text fontSize={14} color={ui.textMuted} textAlign="center" lineHeight={20}>
          Use {label} or your device passcode to continue on this device.
        </Text>
        {developerErrorText(error) ? (
          <Text fontSize={13} color="$red10" textAlign="center">
            {developerErrorText(error)}
          </Text>
        ) : null}
        <Button
          tone="primary"
          size="$4"
          borderRadius={999}
          disabled={busy}
          onPress={() => {
            void (async () => {
              setBusy(true)
              setError(null)
              const result = await authenticateWithBiometrics(`Unlock SHEconomy with ${label}`)
              setBusy(false)
              if (result.success) setLocked(false)
              else setError(result.error)
            })()
          }}
        >
          {busy ? 'Waiting…' : `Unlock with ${label}`}
        </Button>
        <Button
          tone="ghost"
          size="$3"
          disabled={busy}
          onPress={() => {
            void signOutLocal()
          }}
        >
          Sign out instead
        </Button>
      </YStack>
    </PageCenter>
  )
}
