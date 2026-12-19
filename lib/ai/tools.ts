/**
 * Typed SHErpa tool registry. Execution is confirmation-gated in `execute.ts`.
 */

export const SHERPA_TOOL_NAMES = [
  'shop.check_name',
  'shop.draft',
  'shop.create',
  'product.draft_from_text',
  'product.draft_from_image',
  'product.save_draft',
  'cart.add',
  'cart.open',
  'wishlist.add',
  'support.ticket.create',
  'search.listings',
  'order.lookup',
  'shop.health',
  'meeting.draft',
  'post.draft',
] as const

export type SherpaToolName = (typeof SHERPA_TOOL_NAMES)[number]

export type SherpaToolRisk = 'low' | 'medium' | 'high'
export type SherpaToolPermission = 'public' | 'authenticated' | 'seller' | 'staff'

export type SherpaToolDefinition = {
  name: SherpaToolName
  description: string
  permission: SherpaToolPermission
  risk: SherpaToolRisk
  confirmationRequired: boolean
  write: boolean
  idempotent: boolean
}

export const SHERPA_TOOLS: Record<SherpaToolName, SherpaToolDefinition> = {
  'shop.check_name': {
    name: 'shop.check_name',
    description: 'Check whether a shop name is available',
    permission: 'public',
    risk: 'low',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
  'shop.draft': {
    name: 'shop.draft',
    description: 'Draft shop names and a description',
    permission: 'authenticated',
    risk: 'low',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
  'shop.create': {
    name: 'shop.create',
    description: 'Create a shop after confirmation',
    permission: 'authenticated',
    risk: 'high',
    confirmationRequired: true,
    write: true,
    idempotent: true,
  },
  'product.draft_from_text': {
    name: 'product.draft_from_text',
    description: 'Draft a listing from the seller’s own words',
    permission: 'seller',
    risk: 'low',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
  'product.draft_from_image': {
    name: 'product.draft_from_image',
    description: 'Draft a listing from a product photo',
    permission: 'seller',
    risk: 'low',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
  'product.save_draft': {
    name: 'product.save_draft',
    description: 'Save a listing as a draft, never publish',
    permission: 'seller',
    risk: 'high',
    confirmationRequired: true,
    write: true,
    idempotent: true,
  },
  'cart.add': {
    name: 'cart.add',
    description: 'Add a listing to the current cart',
    permission: 'public',
    risk: 'medium',
    confirmationRequired: true,
    write: true,
    idempotent: false,
  },
  'cart.open': {
    name: 'cart.open',
    description: 'Open the cart',
    permission: 'public',
    risk: 'low',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
  'wishlist.add': {
    name: 'wishlist.add',
    description: 'Save a listing to the wishlist',
    permission: 'authenticated',
    risk: 'medium',
    confirmationRequired: true,
    write: true,
    idempotent: true,
  },
  'support.ticket.create': {
    name: 'support.ticket.create',
    description: 'Open a support ticket',
    permission: 'authenticated',
    risk: 'medium',
    confirmationRequired: true,
    write: true,
    idempotent: false,
  },
  'search.listings': {
    name: 'search.listings',
    description: 'Search marketplace listings',
    permission: 'public',
    risk: 'low',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
  'order.lookup': {
    name: 'order.lookup',
    description: 'Look up the signed-in buyer’s orders',
    permission: 'authenticated',
    risk: 'medium',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
  'shop.health': {
    name: 'shop.health',
    description: 'Read the signed-in seller’s shop dashboard',
    permission: 'seller',
    risk: 'medium',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
  'meeting.draft': {
    name: 'meeting.draft',
    description: 'Draft a meeting; the user confirms on the meeting screen',
    permission: 'authenticated',
    risk: 'low',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
  'post.draft': {
    name: 'post.draft',
    description: 'Draft a community post; the user confirms on the composer',
    permission: 'authenticated',
    risk: 'low',
    confirmationRequired: false,
    write: false,
    idempotent: true,
  },
}

export function isSherpaToolName(value: string | null | undefined): value is SherpaToolName {
  return Boolean(value && value in SHERPA_TOOLS)
}

export function getSherpaTool(name: string): SherpaToolDefinition | null {
  return isSherpaToolName(name) ? SHERPA_TOOLS[name] : null
}

const BLOCKED_TOOLS = [
  'payment.charge',
  'refund.issue',
  'payout.send',
  'listing.publish',
  'message.send',
  'account.delete',
  'kyc.submit',
  'admin.ban',
] as const

export function isBlockedSherpaTool(name: string): boolean {
  return (BLOCKED_TOOLS as readonly string[]).includes(name)
}
