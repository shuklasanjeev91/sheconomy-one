import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Share } from 'react-native'
import { useRouter } from 'one'
import { AppLink } from '~/components/navigation/AppLink'

import { CommercePageHeader, CommercePanel } from '~/commerce/components'
import { OrderStatusBadge } from '~/commerce/components/vendor/OrderStatusBadge'
import { cancelCheckoutPayment, resumeCheckoutPayment } from '~/commerce/lib/checkout'
import {
  isAppPayUBridgeUrl,
  isOrderPaymentSettled,
  orderSuccessHeadline,
  orderSuccessSubtitle,
  ordersAwaitingOnlinePayment,
} from '~/commerce/lib/checkout-payment-route'
import { firstCheckoutUrlFromSteps } from '~/commerce/lib/checkout-utils'
import { parsePayuBridgeParams, savePayuBridgeSession } from '~/commerce/lib/payu-bridge'
import { resumeOrderOnlinePayment } from '~/commerce/lib/resume-order-payment'
import {
  clearPendingOrderSuccess,
  fetchCustomerOrdersByIds,
  loadPendingOrderSuccess,
  savePendingOrderSuccess,
  type CustomerOrderSummary,
} from '~/commerce/lib/customer-orders'
import { formatEstimatedDelivery } from '~/commerce/lib/customer-order-lifecycle'
import { Button, Icons, Spinner, Text, XStack, YStack, useAppToast } from '~/components/ui'
import { PageContent } from '~/components/layout'
import { useAppLayout } from '~/hooks/useAppLayout'
import { formatCurrency } from '~/lib/format'
import { developerErrorText } from '~/lib/errors/user-facing'
import { formatOrderDate } from '~/lib/orders/order.utils'
import { openExternalUrl } from '~/lib/platform/openUrl'
import { getInviteShareUrlWithRewardsUtm, REWARDS_BRAND } from '~/lib/rewards'
import { ensureReferralCode } from '~/lib/referral/invite'
import { commerceRoutes } from '~/lib/routes'
import { useProfile } from '~/hooks/useProfile'
import { useAppUi } from '~/lib/theme/useAppUi'
import { trackCommerceEvent } from '~/lib/analytics'

const PAYMENT_POLL_MS = 2500
const PAYMENT_POLL_MAX = 12

function parseIdsFromSearch(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('ids') ?? ''
    return raw
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
  } catch {
    return []
  }
}

export function OrderSuccessScreen() {
  const ui = useAppUi()
  const { isDesktopWeb } = useAppLayout()
  const router = useRouter()
  const toast = useAppToast()
  const { user } = useProfile()
  const [orders, setOrders] = useState<CustomerOrderSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [checkoutGroupId, setCheckoutGroupId] = useState<string | null>(null)
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null)
  const [paymentBusy, setPaymentBusy] = useState(false)
  const [confirmingPayment, setConfirmingPayment] = useState(false)
  const purchaseTracked = useRef(false)
  const pollCount = useRef(0)

  const load = useCallback(async () => {
    if (!user?.id) {
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      let ids = parseIdsFromSearch()
      const pending = await loadPendingOrderSuccess()
      if (!ids.length && pending?.orderIds?.length) {
        ids = pending.orderIds
      }
      setCheckoutGroupId(pending?.checkoutGroupId ?? null)
      setCheckoutUrl(pending?.checkoutUrl ?? null)

      if (!ids.length) {
        setOrders([])
        setError(null)
        return
      }

      const result = await fetchCustomerOrdersByIds(ids, user.id)
      setOrders(result.orders)
      setError(result.error)

      const paymentSettled =
        result.orders.length > 0 && result.orders.every((order) => isOrderPaymentSettled(order))

      if (paymentSettled) {
        await clearPendingOrderSuccess()
        if (!purchaseTracked.current) {
          purchaseTracked.current = true
          const primary = result.orders[0]
          trackCommerceEvent('purchase', {
            currency: primary?.currency ?? 'INR',
            value: result.orders.reduce((sum, row) => sum + (row.total_amount ?? 0), 0),
            transactionId: primary?.order_number ?? primary?.id,
            items: result.orders.map((row) => ({
              id: row.id,
              name: row.order_number ?? row.id,
              price: row.total_amount ?? undefined,
              quantity: row.item_count ?? 1,
            })),
          })
        }
      }
    } catch {
      setOrders([])
      setError('Could not load this order. Try again.')
    } finally {
      setIsLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    void load()
  }, [load])

  const awaitingPayment = useMemo(() => ordersAwaitingOnlinePayment(orders), [orders])

  useEffect(() => {
    if (!awaitingPayment || !user?.id) {
      setConfirmingPayment(false)
      return
    }

    setConfirmingPayment(true)
    pollCount.current = 0
    const timer = setInterval(() => {
      pollCount.current += 1
      if (pollCount.current > PAYMENT_POLL_MAX) {
        clearInterval(timer)
        setConfirmingPayment(false)
        return
      }
      void load()
    }, PAYMENT_POLL_MS)

    return () => clearInterval(timer)
  }, [awaitingPayment, load, user?.id])

  useEffect(() => {
    if (!awaitingPayment) setConfirmingPayment(false)
  }, [awaitingPayment])

  const headline = useMemo(
    () => orderSuccessHeadline({ orders, awaitingPayment }),
    [awaitingPayment, orders],
  )

  const subtitle = useMemo(
    () =>
      confirmingPayment && awaitingPayment
        ? 'Confirming payment with your bank… this usually takes a few seconds.'
        : orderSuccessSubtitle({ awaitingPayment }),
    [awaitingPayment, confirmingPayment],
  )

  async function openPaymentUrl(url: string) {
    // PayU bridge: SPA navigation within the app (/orders/payu).
    if (isAppPayUBridgeUrl(url) || /\/orders\/payu(\?|$)/.test(url)) {
      try {
        const parsed = new URL(url, 'https://sheconomy.local')
        const stashed = parsePayuBridgeParams(
          parsed.searchParams.get('action') ?? '',
          parsed.searchParams.get('payload') ?? '',
        )
        if (stashed.action && stashed.fields) {
          savePayuBridgeSession(stashed.action, stashed.fields)
        }
      } catch {
        // continue with navigation
      }
      router.push(url as never)
      return true
    }
    return openExternalUrl(url)
  }

  async function handleResumePayment() {
    if (paymentBusy) return
    const orderId = orders[0]?.id
    if (!orderId && !checkoutGroupId) return
    setPaymentBusy(true)
    try {
      if (orderId) {
        const resumed = await resumeOrderOnlinePayment(orderId)
        if (resumed.ok) {
          setCheckoutUrl(resumed.href)
          const pending = await loadPendingOrderSuccess()
          if (pending) {
            await savePendingOrderSuccess({
              ...pending,
              checkoutUrl: resumed.href,
              awaitingExternalPayment: true,
            })
          }
          router.push(resumed.href as never)
          return
        }
        toast.show('Could not resume payment', { tone: 'danger', message: resumed.error })
        return
      }
      if (!checkoutGroupId) return

      const { data, error: resumeError } = await resumeCheckoutPayment(checkoutGroupId!)
      if (resumeError) {
        toast.show('Could not resume payment', { tone: 'danger', message: resumeError.message })
        return
      }
      const payload = (data ?? {}) as Record<string, unknown>
      const steps = Array.isArray(payload.payment_steps)
        ? (payload.payment_steps as Array<{ checkout_url?: unknown }>)
        : []
      const nextUrl = firstCheckoutUrlFromSteps(steps) ?? checkoutUrl
      if (nextUrl) {
        setCheckoutUrl(nextUrl)
        const pending = await loadPendingOrderSuccess()
        if (pending) {
          await savePendingOrderSuccess({
            ...pending,
            checkoutUrl: nextUrl,
            awaitingExternalPayment: true,
          })
        }
        const opened = await openPaymentUrl(nextUrl)
        if (!opened) {
          toast.show('Payment page blocked', {
            tone: 'info',
            message: 'Allow pop-ups, or open the payment link from your email.',
          })
        }
        return
      }
      toast.show('Payment link not ready', {
        tone: 'info',
        message: 'Your order is reserved. Try again in a moment.',
      })
    } finally {
      setPaymentBusy(false)
    }
  }

  async function handleCancelCheckout() {
    if (!checkoutGroupId || paymentBusy) return
    setPaymentBusy(true)
    try {
      const { error: cancelError } = await cancelCheckoutPayment(checkoutGroupId)
      if (cancelError) {
        toast.show('Could not cancel checkout', { tone: 'danger', message: cancelError.message })
        return
      }
      await clearPendingOrderSuccess()
      setCheckoutGroupId(null)
      setCheckoutUrl(null)
      toast.show('Checkout cancelled', {
        tone: 'success',
        message: 'Reserved stock was released and items can return to your cart.',
      })
      router.push(commerceRoutes.cart)
    } finally {
      setPaymentBusy(false)
    }
  }

  const bottomPad = isDesktopWeb ? '$12' : '$8'

  return (
    <PageContent paddingVertical="$6" paddingBottom={bottomPad} gap="$5">
      <YStack gap="$5" width="100%" flexShrink={0}>
        <YStack gap="$3" alignItems="flex-start">
          <XStack
            alignItems="center"
            justifyContent="center"
            width={52}
            height={52}
            borderRadius={999}
            backgroundColor={ui.badgeSuccessBg}
          >
            <Icons.BadgeCheck size={28} color={ui.success} />
          </XStack>
          <CommercePageHeader title={headline} subtitle={subtitle} />
        </YStack>

        {awaitingPayment && checkoutGroupId ? (
          <CommercePanel gap="$3">
            <Text fontWeight="700" fontSize={15} color={ui.text}>
              Payment required
            </Text>
            <Text fontSize={13} color={ui.textSecondary} lineHeight={18}>
              Complete your payment to confirm this order. Cancelling releases reserved stock
              and returns items to your cart.
            </Text>
            <XStack gap="$2" flexWrap="wrap">
              <Button
                tone="primary"
                size="$3"
                borderRadius={999}
                disabled={paymentBusy}
                onPress={() => void handleResumePayment()}
              >
                {paymentBusy
                  ? 'Working…'
                  : checkoutUrl && isAppPayUBridgeUrl(checkoutUrl)
                    ? 'Continue to SHEPay'
                    : 'Resume payment'}
              </Button>
              <Button
                tone="outline"
                size="$3"
                borderRadius={999}
                disabled={paymentBusy}
                onPress={() => void handleCancelCheckout()}
              >
                Cancel checkout
              </Button>
            </XStack>
          </CommercePanel>
        ) : null}

        {isLoading && orders.length === 0 ? (
          <YStack alignItems="center" paddingVertical="$8" gap="$3" minHeight={220}>
            <Spinner size="large" color={ui.brand} />
            <Text fontSize={13} color={ui.textMuted}>
              Loading your order…
            </Text>
          </YStack>
        ) : error && orders.length === 0 ? (
          <CommercePanel alignItems="center" gap="$3">
            <Text fontWeight="700" fontSize={16} color={ui.text} textAlign="center">
              Couldn’t load this order
            </Text>
            <Text fontSize={14} color={ui.textMuted} textAlign="center">
              {developerErrorText(error)}
            </Text>
            <Button tone="primary" size="$3" borderRadius={999} onPress={() => void load()}>
              Try again
            </Button>
          </CommercePanel>
        ) : !isLoading && orders.length === 0 ? (
          <CommercePanel alignItems="center" gap="$3">
            <Text fontWeight="700" fontSize={16} color={ui.text} textAlign="center">
              No recent order found
            </Text>
            <Text fontSize={14} color={ui.textMuted} textAlign="center" lineHeight={20}>
              If you just paid in another tab, open Your orders — or place a new order from the
              cart.
            </Text>
            <Button
              tone="primary"
              size="$3"
              borderRadius={999}
              onPress={() => router.push(commerceRoutes.orders)}
            >
              View your orders
            </Button>
          </CommercePanel>
        ) : (
          <YStack gap="$3" width="100%">
            {orders.map((order) => {
              const eta = formatEstimatedDelivery(order.estimated_delivery_date)
              const unpaid = ordersAwaitingOnlinePayment([order])
              const paymentLine = [order.payment_mode, order.payment_status]
                .filter(Boolean)
                .join(' · ')

              return (
                <CommercePanel key={order.id} gap="$3">
                  <XStack justifyContent="space-between" alignItems="flex-start" gap="$3">
                    <YStack flex={1} gap={4} minWidth={0}>
                      <Text fontWeight="800" fontSize={16} color={ui.text}>
                        Order #{order.order_number}
                      </Text>
                      <Text fontSize={13} color={ui.textSecondary}>
                        {order.shop_name ?? 'Shop'}
                        {order.item_count ? ` · ${order.item_count} items` : ''}
                      </Text>
                      <Text fontSize={12} color={ui.textMuted}>
                        {unpaid
                          ? `Awaiting payment · reserved ${formatOrderDate(order.created_at, true)}`
                          : `Placed ${formatOrderDate(order.created_at, true)}`}
                      </Text>
                    </YStack>
                    <YStack alignItems="flex-end" gap="$2" flexShrink={0}>
                      <OrderStatusBadge status={order.order_status} size="sm" />
                      <Text fontWeight="800" fontSize={15} color={ui.text}>
                        {formatCurrency(order.total_amount, order.currency)}
                      </Text>
                    </YStack>
                  </XStack>

                  {paymentLine || eta ? (
                    <YStack gap={2}>
                      {paymentLine ? (
                        <Text fontSize={12} color={ui.textSecondary} textTransform="capitalize">
                          Payment: {paymentLine}
                        </Text>
                      ) : null}
                      {eta && !unpaid ? (
                        <Text fontSize={12} color={ui.textSecondary}>
                          Estimated delivery: {eta}
                        </Text>
                      ) : null}
                    </YStack>
                  ) : null}

                  <XStack gap="$2" flexWrap="wrap">
                    <AppLink href={commerceRoutes.order(order.id)} asChild>
                      <Button tone="primary" size="$3" borderRadius={999}>
                        View order
                      </Button>
                    </AppLink>
                    {!unpaid ? (
                      <AppLink href={commerceRoutes.order(order.id)} asChild>
                        <Button
                          tone="outline"
                          size="$3"
                          borderRadius={999}
                          icon={<Icons.Truck size={14} />}
                        >
                          Track package
                        </Button>
                      </AppLink>
                    ) : null}
                  </XStack>
                </CommercePanel>
              )
            })}
          </YStack>
        )}

        {orders.length > 0 && !awaitingPayment ? (
          <CommercePanel gap="$3">
            <Text fontWeight="700" fontSize={15} color={ui.text}>
              Earn Rewards & grow SHEconomy
            </Text>
            <Text fontSize={13} color={ui.textSecondary} lineHeight={18}>
              Cashback lands when your order is delivered. Invite friends — sellers keep 100%,
              and you both earn Rewards.
            </Text>
            <XStack gap="$2" flexWrap="wrap">
              <Button
                tone="primary"
                size="$3"
                borderRadius={999}
                icon={<Icons.Share size={14} />}
                onPress={() => {
                  void (async () => {
                    if (!user?.id) return
                    const codeResult = await ensureReferralCode(user.id)
                    if (!codeResult.code) {
                      toast.show('Invite not ready', { tone: 'warning' })
                      return
                    }
                    const url = getInviteShareUrlWithRewardsUtm(codeResult.code)
                    try {
                      await Share.share({
                        message: `${REWARDS_BRAND.tagline}\n${url}`,
                        url,
                      })
                    } catch {
                      // cancelled
                    }
                  })()
                }}
              >
                Invite for Rewards
              </Button>
              <AppLink href={commerceRoutes.rewards} asChild>
                <Button tone="outline" size="$3" borderRadius={999}>
                  View Rewards
                </Button>
              </AppLink>
            </XStack>
          </CommercePanel>
        ) : null}

        {orders.length > 0 ? (
          <XStack gap="$2" flexWrap="wrap" paddingTop="$1">
            <AppLink href={commerceRoutes.orders} asChild>
              <Button tone="outline" size="$3" borderRadius={999}>
                All orders
              </Button>
            </AppLink>
            <AppLink href={commerceRoutes.home} asChild>
              <Button tone="primary" size="$3" borderRadius={999}>
                Continue shopping
              </Button>
            </AppLink>
          </XStack>
        ) : null}
      </YStack>
    </PageContent>
  )
}
