import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'one'
import { toUserFacingError } from '~/lib/errors/user-facing'

import { Badge, Button, Input, Spinner, Text, XStack, YStack, useAppToast } from '~/components/ui'
import { radius } from '~/config/tokens'
import {
  entityLabel,
  gstEnrollmentLabel,
  gstExemptionReasonLabel,
  type PayuKycDocKind,
  type PayuKycStatus,
  type ShopPayuKycRow,
} from '~/lib/payment/payu-kyc'
import { AdminPayuHubSetup } from '~/features/admin/components/AdminPayuHubSetup'
import { supabase } from '~/lib/supabase'
import { readSupabaseFunctionError } from '~/lib/supabase/function-error'
import { getKycDocumentSignedUrl } from '~/lib/supabase/storage-upload'

type QueueRow = ShopPayuKycRow & {
  shops?: { shop_name: string | null; slug: string | null } | null
}

type DocMeta = { kind: PayuKycDocKind; storage_path: string }

type QueueFilter = 'submitted' | 'payu_pending' | 'errors'

const STATUS_LABEL: Record<PayuKycStatus, string> = {
  draft: 'Draft',
  submitted: 'Waiting for review',
  changes_requested: 'Changes requested',
  payu_pending: 'PayU pending',
  payu_verified: 'Verified',
  rejected: 'Rejected',
}

const DOC_LABEL: Record<PayuKycDocKind, string> = {
  pan: 'PAN',
  bank: 'Bank',
  schedule_c: 'Schedule C',
  gst: 'GST',
  incorporation: 'COI',
  ownership: 'Ownership / deed',
  id_front: 'Govt ID',
  id_back: 'ID back',
}

const FILTERS: { id: QueueFilter; label: string }[] = [
  { id: 'submitted', label: 'Needs review' },
  { id: 'payu_pending', label: 'PayU pending' },
  { id: 'errors', label: 'Setup errors' },
]

export function AdminPayuKycQueue() {
  const router = useRouter()
  const toast = useAppToast()
  const [rows, setRows] = useState<QueueRow[]>([])
  const [docsByShop, setDocsByShop] = useState<Record<string, DocMeta[]>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [filter, setFilter] = useState<QueueFilter>('submitted')
  const [notes, setNotes] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
    let query = supabase
      .from('shop_payu_kyc')
      .select('*, shops(shop_name, slug)')
      .order('updated_at', { ascending: true })

    if (filter === 'submitted') {
      query = query.eq('status', 'submitted')
    } else if (filter === 'payu_pending') {
      query = query.eq('status', 'payu_pending')
    } else {
      query = query.eq('status', 'payu_pending').not('payu_error', 'is', null)
    }

    const { data, error } = await query
    if (error) {
      setLoading(false)
      toast.show('Could not load payout queue', { tone: 'danger', message: toUserFacingError(error, 'Please try again.') })
      return
    }
    const next = (data as QueueRow[]) ?? []
    setRows(next)
    setNotes((prev) => {
      const merged = { ...prev }
      for (const row of next) {
        if (merged[row.shop_id] === undefined) {
          merged[row.shop_id] = row.admin_note ?? ''
        }
      }
      return merged
    })

    const shopIds = next.map((row) => row.shop_id)
    if (shopIds.length) {
      const { data: docs } = await supabase
        .from('shop_kyc_documents')
        .select('shop_id, kind, storage_path')
        .in('shop_id', shopIds)
      const map: Record<string, DocMeta[]> = {}
      for (const doc of docs ?? []) {
        const list = map[doc.shop_id] ?? []
        list.push({ kind: doc.kind as PayuKycDocKind, storage_path: doc.storage_path })
        map[doc.shop_id] = list
      }
      setDocsByShop(map)
    } else {
      setDocsByShop({})
    }
    } catch {
      toast.show('Could not load payout queue', { tone: 'danger', message: 'Please try again.' })
    } finally {
      setLoading(false)
    }
  }, [filter, toast])

  useEffect(() => {
    void load()
  }, [load])

  const emptyCopy = useMemo(() => {
    if (filter === 'submitted') return 'Submitted payout KYC forms will appear here.'
    if (filter === 'payu_pending') return 'No shops waiting on PayU verification right now.'
    return 'No PayU setup errors right now.'
  }, [filter])

  async function openDoc(path: string | null | undefined) {
    if (!path) return
    const url = await getKycDocumentSignedUrl(path)
    if (!url) {
      toast.show('Could not open the document', { tone: 'danger' })
      return
    }
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer')
  }

  function docsForRow(row: QueueRow): Array<{ label: string; path: string }> {
    const fromTable = docsByShop[row.shop_id] ?? []
    const byKind = new Map(fromTable.map((doc) => [doc.kind, doc.storage_path]))
    const legacy: Array<[PayuKycDocKind, string | null]> = [
      ['pan', row.pan_document_path],
      ['bank', row.bank_document_path],
      ['schedule_c', row.schedule_c_document_path],
      ['gst', row.gst_document_path],
    ]
    for (const [kind, path] of legacy) {
      if (path && !byKind.has(kind)) byKind.set(kind, path)
    }
    return Array.from(byKind.entries()).map(([kind, path]) => ({
      label: DOC_LABEL[kind] ?? kind,
      path,
    }))
  }

  async function approve(shopId: string) {
    setBusyId(shopId)
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
      'shepay-create-child',
      { body: { shopId } },
    )
    setBusyId(null)
    if (error || data?.ok === false) {
      const message = await readSupabaseFunctionError(
        error,
        data,
        'Could not create the PayU child merchant. Try again.',
      )
      toast.show('Payout setup did not finish', {
        tone: 'danger',
        message,
      })
      await load()
      return
    }
    toast.show('Registered with PayU — pending verification', { tone: 'success' })
    await load()
  }

  async function review(shopId: string, status: 'changes_requested' | 'rejected') {
    setBusyId(shopId)
    const { data: userData } = await supabase.auth.getUser()
    const { error } = await supabase
      .from('shop_payu_kyc')
      .update({
        status,
        admin_note: (notes[shopId] ?? '').trim() || null,
        reviewed_by: userData.user?.id ?? null,
        reviewed_at: new Date().toISOString(),
      })
      .eq('shop_id', shopId)
    setBusyId(null)
    if (error) {
      toast.show('Could not update the application', { tone: 'danger', message: toUserFacingError(error, 'Please try again.') })
      return
    }
    toast.show(status === 'rejected' ? 'Application rejected' : 'Sent back to the vendor', {
      tone: 'success',
    })
    await load()
  }

  return (
    <YStack gap="$4" padding="$4">
      <YStack gap="$1">
        <Text fontSize={22} fontWeight="800">
          Payout KYC queue
        </Text>
        <Text color="$color10">
          Sellers register as PayU child merchants automatically on submit. Use this queue to review
          entity docs, request changes, or retry failed registrations.
        </Text>
      </YStack>

      <AdminPayuHubSetup />

      <XStack gap="$2" flexWrap="wrap">
        {FILTERS.map((item) => {
          const active = filter === item.id
          return (
            <Button
              key={item.id}
              size="$2"
              tone={active ? 'primary' : 'outline'}
              borderRadius={999}
              onPress={() => setFilter(item.id)}
            >
              {item.label}
            </Button>
          )
        })}
      </XStack>

      {loading ? (
        <XStack alignItems="center" gap="$2" padding="$2">
          <Spinner size="small" />
          <Text>Loading payout applications…</Text>
        </XStack>
      ) : rows.length === 0 ? (
        <YStack
          padding="$4"
          borderRadius={radius.card}
          borderWidth={1}
          borderColor="$borderColor"
          gap="$2"
        >
          <Text fontWeight="700">No applications waiting</Text>
          <Text color="$color10">{emptyCopy}</Text>
        </YStack>
      ) : (
        rows.map((row) => {
          const busy = busyId === row.shop_id
          const canApprove = row.status === 'submitted' || Boolean(row.payu_error)
          const docs = docsForRow(row)
          return (
            <YStack
              key={row.shop_id}
              gap="$2"
              padding="$4"
              borderRadius={radius.card}
              borderWidth={1}
              borderColor="$borderColor"
            >
              <XStack alignItems="center" gap="$2" flexWrap="wrap">
                <Text fontWeight="800">{row.shops?.shop_name || row.business_name || 'Shop'}</Text>
                <Badge tone={row.payu_error ? 'danger' : 'warning'}>{STATUS_LABEL[row.status]}</Badge>
                <Badge tone="info">{entityLabel(row.business_entity_id)}</Badge>
              </XStack>
              <Text>
                Legal: {row.legal_name} · Trade: {row.business_name}
              </Text>
              <Text>
                {row.email} · {row.mobile}
              </Text>
              <Text>
                PAN {row.pan_number} · IFSC {row.ifsc}
              </Text>
              <Text>
                GST: {gstEnrollmentLabel(row.gst_enrollment)}
                {row.gst_number ? ` · ${row.gst_number}` : ''}
                {row.gst_enrollment === 'not_registered'
                  ? ` · ${gstExemptionReasonLabel(row.gst_exemption_reason)}`
                  : ''}
              </Text>
              {row.cin ? <Text>CIN: {row.cin}</Text> : null}
              {row.llpin ? <Text>LLPIN: {row.llpin}</Text> : null}
              {row.registration_number ? (
                <Text>Registration: {row.registration_number}</Text>
              ) : null}
              {row.payu_error ? (
                <Text color="$red10" fontWeight="600">
                  PayU error: {row.payu_error}
                </Text>
              ) : null}
              <XStack gap="$2" flexWrap="wrap">
                {docs.map((doc) => (
                  <Button
                    key={`${row.shop_id}-${doc.label}-${doc.path}`}
                    size="$2"
                    tone="outline"
                    onPress={() => void openDoc(doc.path)}
                  >
                    {doc.label}
                  </Button>
                ))}
                <Button
                  size="$2"
                  tone="outline"
                  onPress={() => router.push(`/admin/shops` as never)}
                >
                  Open shops
                </Button>
              </XStack>

              {row.status === 'submitted' || row.status === 'changes_requested' ? (
                <Input
                  value={notes[row.shop_id] ?? ''}
                  onChangeText={(value) =>
                    setNotes((prev) => ({
                      ...prev,
                      [row.shop_id]: value,
                    }))
                  }
                  placeholder="Admin note for the seller (optional)"
                />
              ) : null}

              <XStack gap="$2" flexWrap="wrap">
                {canApprove ? (
                  <Button
                    size="$3"
                    tone="primary"
                    disabled={busy}
                    onPress={() => void approve(row.shop_id)}
                  >
                    {row.payu_error ? 'Retry registration' : 'Register with PayU'}
                  </Button>
                ) : null}
                {row.status === 'submitted' ? (
                  <>
                    <Button
                      size="$3"
                      tone="outline"
                      disabled={busy}
                      onPress={() => void review(row.shop_id, 'changes_requested')}
                    >
                      Request changes
                    </Button>
                    <Button
                      size="$3"
                      tone="destructive"
                      disabled={busy}
                      onPress={() => void review(row.shop_id, 'rejected')}
                    >
                      Reject
                    </Button>
                  </>
                ) : null}
              </XStack>
            </YStack>
          )
        })
      )}
    </YStack>
  )
}
