/**
 * Execute confirmed SHErpa tools through existing SHEconomy APIs, then verify.
 */

import { fetchCustomerOrderHistory } from '~/commerce/lib/buyer-account'
import { addListingToCart, getOrCreateCart } from '~/commerce/lib/cart'
import { resolveCartActor } from '~/commerce/lib/cart-rpc-fetch'
import { searchListingsPage } from '~/commerce/lib/commerce'
import { addWishlistItem } from '~/commerce/lib/wishlist'
import { canAccessStaffConsole } from '~/features/admin/staff-console'
import { draftListingFromImage, draftShopWithAi } from '~/lib/ai/client'
import {
  persistIdempotency,
  persistSherpaWorkflow,
  readPersistedIdempotency,
} from '~/lib/ai/persist'
import { authorizeSherpaTool, trustedShopId, trustedUserId, type SherpaActor } from '~/lib/ai/policy'
import { getSherpaTool } from '~/lib/ai/tools'
import {
  consumeSherpaApproval,
  getSherpaWorkflow,
  readIdempotentResult,
  rememberIdempotentResult,
  shopCreateIdempotencyKey,
  transitionSherpaWorkflow,
  type SherpaListingPreview,
  type SherpaShopPreview,
  type SherpaWorkflow,
} from '~/lib/ai/workflows'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { createSupportTicket } from '~/lib/help/support'
import type { HelpProduct } from '~/lib/help/types'
import { listingPublishOrchestrator } from '~/lib/listing/listing-publish.orchestrator'
import { LISTING_TYPES } from '~/lib/listing/listing.type'
import type { UserRole } from '~/lib/profile/profile.type'
import {
  checkShopNameAvailability,
  createShop,
  getMyShop,
  getShopById,
  getShopDashboard,
} from '~/lib/shop/shop.service'
import { DEFAULT_SHOP_CURRENCY } from '~/lib/shop/shop.type'
import { supabase } from '~/lib/supabase'

export async function resolveSherpaActor(): Promise<SherpaActor> {
  const { data } = await supabase.auth.getUser()
  const userId = data.user?.id ?? null
  if (!userId) return { userId: null, role: null, shopId: null }
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
  const shop = await getMyShop(userId)
  return {
    userId,
    role: (profile?.role as UserRole | undefined) ?? null,
    shopId: shop.data?.id ?? null,
  }
}

function isListingDraftCommand(message: string): boolean {
  return /\b(save|create|add)\b.{0,40}\b(listing|product)( draft)?\b/i.test(message)
}

function draftListingFromText(
  message: string,
  titleHint?: string,
  descriptionHint?: string,
): SherpaListingPreview {
  const cleaned = message.replace(/\s+/g, ' ').trim()
  const title = (titleHint || cleaned.split(/[.!?]/)[0] || 'Draft listing').trim().slice(0, 120)
  const description = (
    descriptionHint?.trim() ||
    (isListingDraftCommand(cleaned) ? title : cleaned)
  ).slice(0, 4000)
  return {
    kind: 'listing',
    title,
    description,
    tags: [],
    price: null,
    verifiedFields: ['title', 'description'],
    inferredFields: [],
    listingType: 'physical',
  }
}

export async function buildShopPreview(input: {
  message: string
  shopName?: string
}): Promise<SherpaShopPreview> {
  let name = input.shopName?.trim() || ''
  let description = ''
  try {
    const draft = await draftShopWithAi({
      prompt: input.message,
      currentName: name || null,
    })
    if (!name) name = draft.names[0] ?? ''
    description = draft.description
  } catch {
    description = input.message.trim().slice(0, 1000)
  }
  if (!name) name = 'My SHEconomy Shop'
  if (!description.trim() || description.trim() === input.message.trim()) {
    description = `${name} is a SHEconomy shop. Add your own story before you publish listings.`
  }
  const availability = await checkShopNameAvailability(name)
  return {
    kind: 'shop',
    name,
    description,
    categories: [],
    currency: DEFAULT_SHOP_CURRENCY,
    nameAvailable: availability.data?.available ?? null,
    checklist: [
      { id: 'name', label: 'Shop name', done: Boolean(name) },
      { id: 'description', label: 'Description', done: Boolean(description) },
      { id: 'currency', label: `Currency ${DEFAULT_SHOP_CURRENCY}`, done: true },
      { id: 'confirm', label: 'Your confirmation', done: false },
      { id: 'verify', label: 'Saved shop verified', done: false },
    ],
  }
}

export async function buildListingPreview(input: {
  message: string
  title?: string
  description?: string
  imageDataUrl?: string | null
}): Promise<SherpaListingPreview> {
  if (input.imageDataUrl) {
    try {
      const draft = await draftListingFromImage({ dataUrl: input.imageDataUrl })
      return {
        kind: 'listing',
        title: draft.title,
        description: draft.description,
        tags: draft.tags,
        price: draft.suggestedPriceInr,
        verifiedFields: ['title', 'description'],
        inferredFields: draft.suggestedPriceInr ? ['price'] : [],
        listingType: 'physical',
      }
    } catch {
      // Fall through to the seller’s own words.
    }
  }
  return draftListingFromText(input.message, input.title, input.description)
}

async function verifyShop(shopId: string, userId: string) {
  const shop = await getShopById(shopId)
  if (!shop.success || !shop.data) return { ok: false as const, error: 'Shop was not saved.' }
  if (shop.data.user_id !== userId) return { ok: false as const, error: 'Shop owner did not match.' }
  return { ok: true as const, shop: shop.data }
}

async function verifyListingDraft(listingId: string, shopId: string) {
  const { data, error } = await supabase
    .from('listings')
    .select('id, title, listing_status, is_active, shop_id')
    .eq('id', listingId)
    .maybeSingle()
  if (error || !data) return { ok: false as const, error: 'Listing draft was not saved.' }
  if (data.shop_id !== shopId) return { ok: false as const, error: 'Listing shop did not match.' }
  if (data.listing_status !== 'draft' || data.is_active) {
    return { ok: false as const, error: 'Listing was not kept as a draft.' }
  }
  return { ok: true as const, listing: data }
}

export async function executeSherpaRead(workflow: SherpaWorkflow, actor: SherpaActor) {
  const userId = trustedUserId(actor)
  switch (workflow.tool) {
    case 'shop.check_name': {
      const name = String(workflow.input.shopName ?? '')
      const availability = await checkShopNameAvailability(name)
      return {
        available: availability.data?.available ?? false,
        name,
      }
    }
    case 'search.listings': {
      const query = String(workflow.input.query ?? workflow.input.message ?? '')
      const page = await searchListingsPage(query, 0, { pageSize: 4 })
      return { listingIds: page.items.map((item) => item.id), error: page.error }
    }
    case 'order.lookup': {
      if (!userId) throw new Error('Sign in to look up your orders.')
      const history = await fetchCustomerOrderHistory(userId)
      return {
        orders: history.orders.slice(0, 5).map((order) => ({
          order_number: order.order_number,
          order_status: order.order_status,
        })),
        error: history.error,
      }
    }
    case 'shop.health': {
      const shopId = trustedShopId(actor)
      if (!shopId) throw new Error('Create a shop to see shop health.')
      const dashboard = await getShopDashboard(shopId)
      return { shopId, dashboard: dashboard.data, error: dashboard.error }
    }
    default:
      return {}
  }
}

export async function confirmAndExecuteSherpaWorkflow(input: {
  workflowId: string
  approvalId: string
}): Promise<SherpaWorkflow> {
  const actor = await resolveSherpaActor()
  const userId = trustedUserId(actor)
  const workflow = getSherpaWorkflow(input.workflowId)
  if (!workflow) throw new Error('That action is no longer available.')
  if (!userId) throw new Error('Sign in to continue with this action.')

  const tool = getSherpaTool(workflow.tool)
  const policy = authorizeSherpaTool(workflow.tool, actor)
  if (!policy.ok) throw new Error(policy.reason ?? 'This action is not allowed.')
  if (!tool?.confirmationRequired) throw new Error('This action does not need confirmation.')

  const consumed = consumeSherpaApproval({
    approvalId: input.approvalId,
    userId,
    workflowId: workflow.id,
  })
  if (!consumed.ok) throw new Error(consumed.reason)

  transitionSherpaWorkflow(workflow.id, 'EXECUTING')
  try {
    const result = await runWriteTool(workflow, actor)
    transitionSherpaWorkflow(workflow.id, 'VERIFYING', { result })
    const verified = await verifyWrite(workflow, actor, result)
    if (!verified.ok) {
      const failed = transitionSherpaWorkflow(workflow.id, 'FAILED', {
        result,
        error: verified.error,
      })
      await persistSherpaWorkflow(failed)
      return failed
    }
    const completed = transitionSherpaWorkflow(workflow.id, 'COMPLETED', {
      result: { ...result, verified: true },
      error: null,
    })
    await persistSherpaWorkflow(completed)
    return completed
  } catch (error) {
    const failed = transitionSherpaWorkflow(workflow.id, 'FAILED', {
      error: toUserFacingError(error, 'SHERPA could not finish that action.'),
    })
    await persistSherpaWorkflow(failed)
    return failed
  }
}

async function runWriteTool(
  workflow: SherpaWorkflow,
  actor: SherpaActor,
): Promise<Record<string, unknown>> {
  const userId = trustedUserId(actor)
  if (!userId) throw new Error('Sign in to continue with this action.')

  if (workflow.tool === 'shop.create') {
    const preview = workflow.preview?.kind === 'shop' ? workflow.preview : null
    const shopName = String(preview?.name ?? workflow.input.shopName ?? '').trim()
    const key = workflow.idempotencyKey || shopCreateIdempotencyKey(shopName)
    const cached =
      readIdempotentResult(userId, 'shop.create', key)?.result ??
      (await readPersistedIdempotency(userId, 'shop.create', key))
    if (cached?.shopId) return cached

    const existing = await getMyShop(userId)
    if (existing.data?.id && existing.data.shop_name?.trim().toLowerCase() === shopName.toLowerCase()) {
      const reused = { shopId: existing.data.id, shopName: existing.data.shop_name, reused: true }
      rememberIdempotentResult({ key, userId, tool: 'shop.create', result: reused })
      await persistIdempotency({ userId, tool: 'shop.create', key, result: reused })
      return reused
    }

    const created = await createShop(
      {
        shop_name: shopName,
        shop_description: preview?.description ?? '',
        shop_currency: preview?.currency ?? DEFAULT_SHOP_CURRENCY,
        shop_categories: preview?.categories ?? [],
      },
      userId,
    )
    if (!created.success || !created.data?.id) {
      throw new Error(created.error || 'Could not create the shop.')
    }
    const result = { shopId: created.data.id, shopName: created.data.shop_name }
    rememberIdempotentResult({ key, userId, tool: 'shop.create', result })
    await persistIdempotency({ userId, tool: 'shop.create', key, result })
    return result
  }

  if (workflow.tool === 'product.save_draft') {
    const shopId = trustedShopId(actor)
    if (!shopId) throw new Error('Create a shop before saving a listing draft.')
    const preview = workflow.preview?.kind === 'listing' ? workflow.preview : null
    if (!preview?.title) throw new Error('Add a listing title before saving.')
    const published = await listingPublishOrchestrator.publishListing(
      {
        shop_id: shopId,
        title: preview.title,
        description: preview.description,
        listing_type: LISTING_TYPES.PHYSICAL,
        price: preview.price ?? 0,
        tags: preview.tags,
      },
      { publishImmediately: false, rollbackOnFailure: true },
    )
    if (!published.success || !published.listing_id) {
      throw new Error(
        typeof published.error_details === 'string'
          ? published.error_details
          : 'Could not save the listing draft.',
      )
    }
    return { listingId: published.listing_id, shopId, title: preview.title }
  }

  if (workflow.tool === 'cart.add') {
    const listingId = String(workflow.input.listingId ?? '')
    if (!listingId) throw new Error('Open a product before adding it to the cart.')
    const cartActor = await resolveCartActor(userId)
    const { cart, error } = await getOrCreateCart({
      userId: cartActor.userId,
      sessionId: cartActor.sessionId,
    })
    if (error || !cart?.id) throw new Error(error || 'Could not open the cart.')
    const added = await addListingToCart({
      cartId: cart.id,
      listingId,
      asGuest: cartActor.asGuest,
    })
    if (added.error) throw new Error(added.error)
    return { listingId, cartId: cart.id }
  }

  if (workflow.tool === 'wishlist.add') {
    const listingId = String(workflow.input.listingId ?? '')
    if (!listingId) throw new Error('Open a product before saving it.')
    const saved = await addWishlistItem(userId, listingId)
    if (saved.error) throw new Error(saved.error)
    return { listingId }
  }

  if (workflow.tool === 'support.ticket.create') {
    const subject = String(workflow.input.subject ?? 'SHERPA support request').slice(0, 120)
    const description = String(workflow.input.message ?? workflow.input.description ?? '').trim()
    const product = (String(workflow.input.product ?? 'commerce') || 'commerce') as Exclude<
      HelpProduct,
      ''
    >
    const ticket = await createSupportTicket({
      userId,
      subject,
      description: description || subject,
      product: product === ('' as never) ? 'commerce' : product,
    })
    if (ticket.error || !ticket.ticketId) throw new Error(ticket.error || 'Could not open the ticket.')
    return { ticketId: ticket.ticketId }
  }

  throw new Error('That action is not available in SHERPA yet.')
}

async function verifyWrite(
  workflow: SherpaWorkflow,
  actor: SherpaActor,
  result: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = trustedUserId(actor)
  if (!userId) return { ok: false, error: 'Sign in to continue with this action.' }

  if (workflow.tool === 'shop.create') {
    const shopId = String(result.shopId ?? '')
    const verified = await verifyShop(shopId, userId)
    return verified.ok ? { ok: true } : verified
  }
  if (workflow.tool === 'product.save_draft') {
    const listingId = String(result.listingId ?? '')
    const shopId = trustedShopId(actor)
    if (!shopId) return { ok: false, error: 'Shop not found.' }
    const verified = await verifyListingDraft(listingId, shopId)
    return verified.ok ? { ok: true } : verified
  }
  if (workflow.tool === 'cart.add') {
    const cartId = String(result.cartId ?? '')
    const listingId = String(result.listingId ?? '')
    const { data } = await supabase
      .from('cart_items')
      .select('id')
      .eq('cart_id', cartId)
      .eq('listing_id', listingId)
      .limit(1)
    return data?.length ? { ok: true } : { ok: false, error: 'Cart was not updated.' }
  }
  if (workflow.tool === 'wishlist.add') {
    const listingId = String(result.listingId ?? '')
    const { data } = await supabase
      .from('wishlists')
      .select('id')
      .eq('user_id', userId)
      .eq('listing_id', listingId)
      .maybeSingle()
    return data ? { ok: true } : { ok: false, error: 'Wishlist was not updated.' }
  }
  if (workflow.tool === 'support.ticket.create') {
    const ticketId = String(result.ticketId ?? '')
    const { data } = await supabase
      .from('support_tickets')
      .select('id, user_id')
      .eq('id', ticketId)
      .maybeSingle()
    return data?.user_id === userId ? { ok: true } : { ok: false, error: 'Ticket was not saved.' }
  }
  return { ok: true }
}

export function actorIsStaff(actor: SherpaActor): boolean {
  return canAccessStaffConsole((actor.role ?? null) as UserRole | null)
}
