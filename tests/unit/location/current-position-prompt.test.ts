import { beforeEach, describe, expect, it, vi } from 'vitest'

const getLocationPermissionStatus = vi.fn()
const requestForegroundLocationPermission = vi.fn()

vi.mock('~/lib/location/permissions', async () => {
  const actual = await vi.importActual<typeof import('~/lib/location/permissions')>(
    '~/lib/location/permissions',
  )
  return {
    ...actual,
    getLocationPermissionStatus: (...args: unknown[]) => getLocationPermissionStatus(...args),
    requestForegroundLocationPermission: (...args: unknown[]) =>
      requestForegroundLocationPermission(...args),
  }
})

describe('getCurrentPosition allowPrompt', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('does not prompt when allowPrompt is false and permission is undetermined', async () => {
    getLocationPermissionStatus.mockResolvedValue('undetermined')
    const { getCurrentPosition } = await import('~/lib/location/current-position')
    const result = await getCurrentPosition({ allowPrompt: false })
    expect(result.coords).toBeNull()
    expect(result.permission).toBe('undetermined')
    expect(result.error).toBeNull()
    expect(requestForegroundLocationPermission).not.toHaveBeenCalled()
  })

  it('does not prompt when allowPrompt is false and permission is denied', async () => {
    getLocationPermissionStatus.mockResolvedValue('denied')
    const { getCurrentPosition } = await import('~/lib/location/current-position')
    const result = await getCurrentPosition({ allowPrompt: false })
    expect(result.coords).toBeNull()
    expect(result.permission).toBe('denied')
    expect(requestForegroundLocationPermission).not.toHaveBeenCalled()
  })
})
