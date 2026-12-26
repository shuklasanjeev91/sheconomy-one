import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocalSearchParams, useRouter } from 'one'

import { ListingPublishErrorBoundary } from '~/commerce/components/ListingPublishErrorBoundary'
import { PageCenter } from '~/components/layout/FullWidthLayout'
import { useAppToast } from '~/components/ui/useAppToast'
import {
  ScrollView,
  Spinner,
  Text,
  YStack,
} from '~/components/ui/chrome'
import { useAppLayout } from '~/hooks/useAppLayout'
import { APP_LAYOUT } from '~/lib/layout/constants'
import { loadAttributes } from '~/lib/listing/listing-attributes.store'
import { loadImages } from '~/lib/listing/listing-images.store'
import { loadMaterials } from '~/lib/listing/listing-materials.store'
import { loadVariations } from '~/lib/listing/listing-variations.store'
import { loadListingCategories } from '~/lib/listing/listing-categories.store'
import {
  publishListing,
  resetPublishState,
  selectPublishProgressInfo,
} from '~/lib/listing/listing-publish.store'
import {
  getDefaultListingFormData,
  LISTING_STATUS,
  type ListingFormData,
  type ListingType,
} from '~/lib/listing/listing.type'
import {
  initFormForType,
  loadFormFromListing,
  loadListingDetails,
  resetListingFormData,
  setListingStatus,
  updateListingField,
  updateListingWithDetails,
  validateForm,
} from '~/lib/listing/listing.store'
import { toFriendlyListingError } from '~/lib/listing/listing.errors'
import { validateListingData } from '~/lib/listing/listing.validation'
import { DEFAULT_SHOP_CURRENCY } from '~/lib/shop/shop.type'
import { getCurrencySymbol } from '~/lib/shop/shop.utils'
import { vendorRoutes } from '~/lib/routes'
import { useAppDispatch, useAppSelector } from '~/lib/store/hooks'
import { useAppUi } from '~/lib/theme/useAppUi'

import { ListingPublishFooter, ListingPublishTopBar } from '~/commerce/components/vendor/listing-publish/ListingPublishFooter'
import {
  ListingPublishPageHeader,
  ListingPublishStepNav,
} from '~/commerce/components/vendor/listing-publish/ListingPublishStepNav'
import {
  LISTING_PUBLISH_COPY,
  LISTING_PUBLISH_STEP_IDS,
  LISTING_PUBLISH_STEPS,
  type ListingPublishStepId,
} from '~/commerce/components/vendor/listing-publish/listing-publish.constants'
import {
  buildFormFromListingDetails,
  ensureImageBlobsForPublish,
  formDataToPublishPayload,
  mergeListingMetadata,
  listingUsesVariantPricing,
  newVariationDraft,
  stepForListingField,
  updateListingMetadataField,
  validateFullPublishForm,
  validatePublishStep,
  withVariantListingPrice,
} from '~/commerce/components/vendor/listing-publish/listing-publish.utils'
import type { ListingComposeAiApply } from '~/commerce/components/vendor/listing-publish/ListingComposeAiBar'
import { BasicInfoStep } from '~/commerce/components/vendor/listing-publish/steps/BasicInfoStep'
import { CategoriesStep } from '~/commerce/components/vendor/listing-publish/steps/CategoriesStep'
import { DetailsStep } from '~/commerce/components/vendor/listing-publish/steps/DetailsStep'
import { ImagesStep } from '~/commerce/components/vendor/listing-publish/steps/ImagesStep'
import { PricingStep } from '~/commerce/components/vendor/listing-publish/steps/PricingStep'
import { SeoStep } from '~/commerce/components/vendor/listing-publish/steps/SeoStep'

const PRODUCT_INFO_ERROR_FIELDS = [
  'brand',
  'generic_name',
  'manufacturer_name',
  'manufacturer_address',
  'country_of_origin',
  'key_features',
  'expiry_date',
] as const

export function VendorListingPublishScreen() {
  return (
    <ListingPublishErrorBoundary
      scope="VendorListingPublish"
      title="We couldn't load the listing composer"
      onReset={() => {
        // Parent remount handled by retry in boundary; publish state reset on next mount.
      }}
    >
      <VendorListingPublishContent />
    </ListingPublishErrorBoundary>
  )
}

function VendorListingPublishContent() {
  const ui = useAppUi()
  const router = useRouter()
  const toast = useAppToast()
  const dispatch = useAppDispatch()
  const { isDesktop, safeBottom } = useAppLayout()
  const footerSafeBottom = isDesktop ? safeBottom : safeBottom + APP_LAYOUT.mobileTabBarHeight
  const params = useLocalSearchParams<{ id?: string }>()

  const editListingId = typeof params.id === 'string' ? params.id : undefined
  const isEditMode = Boolean(editListingId)

  const shop = useAppSelector((s) => s.shop.currentShop)
  const formData = useAppSelector((s) => s.listing.formData)
  const validation = useAppSelector((s) => s.listing.validation)
  const isLoadingDetails = useAppSelector((s) => s.listing.isLoadingDetails)
  const isUpdating = useAppSelector((s) => s.listing.isUpdating)
  const publishProgress = useAppSelector(selectPublishProgressInfo)

  const [activeStep, setActiveStep] = useState<ListingPublishStepId>(LISTING_PUBLISH_STEP_IDS.BASIC)
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({})
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [hydrated, setHydrated] = useState(!isEditMode)

  const usesVariantPricing = listingUsesVariantPricing(formData.variations)
  const hiddenStepIds = useMemo(
    () => (usesVariantPricing ? [LISTING_PUBLISH_STEP_IDS.PRICING] : []),
    [usesVariantPricing],
  )

  useEffect(() => {
    if (usesVariantPricing && activeStep === LISTING_PUBLISH_STEP_IDS.PRICING) {
      setActiveStep(LISTING_PUBLISH_STEP_IDS.DETAILS)
    }
  }, [activeStep, usesVariantPricing])

  const stepConfig = useMemo(
    () => LISTING_PUBLISH_STEPS.find((step) => step.id === activeStep) ?? LISTING_PUBLISH_STEPS[0],
    [activeStep],
  )

  const currency = shop?.shop_currency || DEFAULT_SHOP_CURRENCY
  const currencySymbol = getCurrencySymbol(currency)
  const shopSlug =
    shop?.slug || shop?.shop_name?.toLowerCase().replace(/\s+/g, '-') || 'shop'

  useEffect(() => {
    if (!isEditMode) {
      dispatch(resetListingFormData())
      dispatch(
        loadFormFromListing({
          ...getDefaultListingFormData(),
          shop_id: shop?.id,
          listing_metadata: mergeListingMetadata(undefined),
          materials: [{ material_name: '', percentage: null, certification: '' }],
          variations: [newVariationDraft()],
        }),
      )
      setHydrated(true)
      return
    }

    if (!editListingId) return

    const listingId = editListingId

    async function hydrate() {
      const details = await dispatch(loadListingDetails({ listingId })).unwrap()
      if (!details) return

      const [imagesResult, variationsResult, materialsResult, attributesResult, categoriesResult] =
        await Promise.all([
          dispatch(loadImages(listingId)).unwrap(),
          dispatch(loadVariations(listingId)).unwrap(),
          dispatch(loadMaterials(listingId)).unwrap(),
          dispatch(loadAttributes(listingId)).unwrap(),
          dispatch(loadListingCategories(listingId)).unwrap(),
        ])

      const hydratedForm = buildFormFromListingDetails(details, {
        images: imagesResult.items,
        variations: variationsResult.items,
        materials: materialsResult.items,
        attributes: attributesResult.items,
        categoryIds: categoriesResult.rows.map((row) => ({
          category_id: row.category_id,
          is_primary: row.is_primary ?? false,
        })),
      })

      dispatch(loadFormFromListing(hydratedForm))
      const savedAt = (details as { updated_at?: string | null }).updated_at
      if (savedAt) setLastSavedAt(savedAt)
      setHydrated(true)
    }

    void hydrate().catch((error) => {
      toast.show('Could not load listing', {
        tone: 'danger',
        message: toFriendlyListingError(error),
      })
    })
  }, [dispatch, editListingId, isEditMode, shop?.id, toast])

  useEffect(() => {
    return () => {
      dispatch(resetPublishState())
    }
  }, [dispatch])

  const clearFieldErrors = useCallback(
    (fields: string[]) => {
      setStepErrors((prev) => {
        if (!fields.some((field) => field in prev)) return prev
        const next = { ...prev }
        for (const field of fields) delete next[field]
        return next
      })
      if (fields.some((field) => field in validation.errors)) {
        const errors = { ...validation.errors }
        for (const field of fields) delete errors[field]
        dispatch(validateForm({ isValid: Object.keys(errors).length === 0, errors }))
      }
    },
    [dispatch, validation.errors],
  )

  const updateField = useCallback(
    <K extends keyof ListingFormData>(field: K, value: ListingFormData[K]) => {
      dispatch(updateListingField({ field, value }))
      setLastSavedAt(new Date().toISOString())
      clearFieldErrors(field === 'product_info' ? [...PRODUCT_INFO_ERROR_FIELDS] : [String(field)])
    },
    [clearFieldErrors, dispatch],
  )

  const updateMetadata = useCallback(
    (key: string, value: unknown) => {
      const next = updateListingMetadataField(
        formData.listing_metadata as Record<string, unknown>,
        key as never,
        value,
      )
      dispatch(updateListingField({ field: 'listing_metadata', value: next }))
      setLastSavedAt(new Date().toISOString())
      clearFieldErrors([key])
    },
    [clearFieldErrors, dispatch, formData.listing_metadata],
  )

  const handleChangeType = useCallback(
    (type: ListingType) => {
      dispatch(initFormForType(type))
      dispatch(updateListingField({ field: 'shop_id', value: shop?.id }))
      setLastSavedAt(new Date().toISOString())
    },
    [dispatch, shop?.id],
  )

  const handleAddTag = useCallback(
    (tag: string) => {
      const normalized = tag.trim()
      if (!normalized) return
      const tags = formData.tags ?? []
      if (tags.includes(normalized)) return
      updateField('tags', [...tags, normalized])
    },
    [formData.tags, updateField],
  )

  const handleRemoveTag = useCallback(
    (tag: string) => {
      updateField('tags', (formData.tags ?? []).filter((entry) => entry !== tag))
    },
    [formData.tags, updateField],
  )

  const handleToggleCategory = useCallback(
    (categoryId: string) => {
      const current = formData.categories ?? []
      const exists = current.some((row) => row.category_id === categoryId)
      if (exists) {
        updateField(
          'categories',
          current.filter((row) => row.category_id !== categoryId),
        )
        return
      }
      updateField('categories', [...current, { category_id: categoryId, is_primary: current.length === 0 }])
    },
    [formData.categories, updateField],
  )

  const handleClearCategories = useCallback(() => {
    updateField('categories', [])
  }, [updateField])

  const handleChangeImages = useCallback(
    (images: ListingFormData['images']) => {
      updateField('images', images ?? [])
    },
    [updateField],
  )

  const handleApplyAiDraft = useCallback(
    (draft: ListingComposeAiApply) => {
      if (draft.title?.trim()) updateField('title', draft.title.trim())
      if (draft.description?.trim()) updateField('description', draft.description.trim())
      if (draft.tags?.length) {
        const next = [...(formData.tags ?? [])]
        for (const tag of draft.tags) {
          const normalized = tag.trim()
          if (normalized && !next.includes(normalized)) next.push(normalized)
        }
        updateField('tags', next)
      }
      const currentPrice = Number(formData.price)
      if (
        draft.suggestedPriceInr &&
        draft.suggestedPriceInr > 0 &&
        (!Number.isFinite(currentPrice) || currentPrice <= 0)
      ) {
        updateField('price', draft.suggestedPriceInr)
      }
      if (draft.metaTitle?.trim() && !formData.meta_title?.trim()) {
        updateField('meta_title', draft.metaTitle.trim())
      }
      if (draft.metaDescription?.trim() && !formData.meta_description?.trim()) {
        updateField('meta_description', draft.metaDescription.trim())
      }
      if (draft.categoryHint?.trim() && !formData.category?.trim()) {
        updateField('category', draft.categoryHint.trim())
      }
    },
    [formData.category, formData.meta_description, formData.meta_title, formData.price, formData.tags, updateField],
  )

  const runStepValidation = useCallback(
    (stepId: ListingPublishStepId) => {
      const result = validatePublishStep(stepId, formData)
      setStepErrors(result.errors)
      dispatch(validateForm(validateListingData(formData)))
      return result.isValid
    },
    [dispatch, formData],
  )

  /** Shows every error and opens the first step that has one, so nothing fails out of view. */
  const showInvalidForm = useCallback(
    (errors: Record<string, string>) => {
      setStepErrors(errors)
      const [firstField, firstMessage] = Object.entries(errors)[0] ?? []
      const step = firstField ? stepForListingField(firstField) : activeStep
      const stepLabel = LISTING_PUBLISH_STEPS.find((row) => row.id === step)?.label
      if (step !== activeStep) setActiveStep(step)
      toast.show(stepLabel ? `Check ${stepLabel}` : 'Finish required fields', {
        tone: 'danger',
        message: firstMessage ?? 'Please complete required fields.',
        duration: 6000,
      })
    },
    [activeStep, toast],
  )

  const saveDraft = useCallback(async () => {
    if (!shop?.id) {
      toast.show('No shop selected', { tone: 'danger', message: 'Create a shop before adding products.' })
      return
    }

    try {
      const priced = withVariantListingPrice(formData)
      const full = validateFullPublishForm(priced)
      if (!full.isValid) {
        showInvalidForm(full.errors)
        return
      }

      if (isEditMode && editListingId) {
        const payload = formDataToPublishPayload(priced, shop.id)
        await dispatch(
          updateListingWithDetails({ listingId: editListingId, formData: payload }),
        ).unwrap()
        setLastSavedAt(new Date().toISOString())
        toast.show('Draft saved', { tone: 'success', message: 'Your listing changes were saved.' })
        return
      }

      const images = await ensureImageBlobsForPublish(priced.images)
      const payload = formDataToPublishPayload({ ...priced, images }, shop.id)
      const result = await dispatch(
        publishListing({ listingData: payload, options: { publishImmediately: false } }),
      ).unwrap()

      if (!result.success) {
        throw new Error(
          typeof result.error_details === 'string'
            ? result.error_details
            : 'Could not save draft.',
        )
      }

      setLastSavedAt(new Date().toISOString())
      toast.show('Draft saved', { tone: 'success', message: 'Your listing was saved as a draft.' })
      if (result.listing_id) {
        router.replace(`${vendorRoutes.createListing}?id=${encodeURIComponent(result.listing_id)}` as never)
      }
    } catch (error) {
      toast.show('Save failed', {
        tone: 'danger',
        message: toFriendlyListingError(error),
      })
    }
  }, [dispatch, editListingId, formData, isEditMode, router, shop?.id, showInvalidForm, toast])

  const publishListingNow = useCallback(async () => {
    if (!shop?.id) {
      toast.show('No shop selected', { tone: 'danger' })
      return
    }

    try {
      const priced = withVariantListingPrice(formData)
      const full = validateFullPublishForm(priced)
      if (!full.isValid) {
        showInvalidForm(full.errors)
        return
      }

      if (isEditMode && editListingId) {
        const images = await ensureImageBlobsForPublish(priced.images)
        const payload = formDataToPublishPayload({ ...priced, images }, shop.id)
        await dispatch(
          updateListingWithDetails({
            listingId: editListingId,
            formData: { ...payload, listing_status: LISTING_STATUS.ACTIVE, is_active: true },
          }),
        ).unwrap()
        await dispatch(
          setListingStatus({ listingId: editListingId, status: LISTING_STATUS.ACTIVE }),
        ).unwrap()
        toast.show('Published', { tone: 'success', message: 'Your listing is now live.' })
        router.push(vendorRoutes.products)
        return
      }

      const images = await ensureImageBlobsForPublish(priced.images)
      const payload = formDataToPublishPayload({ ...priced, images }, shop.id)
      const result = await dispatch(
        publishListing({ listingData: payload, options: { publishImmediately: true } }),
      ).unwrap()

      if (!result.success) {
        throw new Error(
          typeof result.error_details === 'string'
            ? result.error_details
            : 'Publication failed.',
        )
      }

      toast.show('Published', { tone: 'success', message: 'Your listing is now live.' })
      router.push(vendorRoutes.products)
    } catch (error) {
      toast.show('Publish failed', {
        tone: 'danger',
        message: toFriendlyListingError(error),
      })
    }
  }, [dispatch, editListingId, formData, isEditMode, router, shop?.id, showInvalidForm, toast])

  const isSaving = isUpdating || publishProgress.isPublishing

  if (!shop || (isEditMode && (!hydrated || isLoadingDetails))) {
    return (
      <PageCenter>
        <Spinner size="large" />
      </PageCenter>
    )
  }

  const displayErrors = { ...validation.errors, ...stepErrors }
  const showPublish = activeStep === LISTING_PUBLISH_STEP_IDS.SEO
  const savedVariations = (formData.variations ?? []).filter((row) =>
    Boolean(row.variation_value?.trim() || row.id),
  )
  const existingSummary = [
    savedVariations.length
      ? `${savedVariations.length} variant${savedVariations.length === 1 ? '' : 's'}`
      : null,
    (formData.images ?? []).length
      ? `${formData.images?.length} photo${formData.images?.length === 1 ? '' : 's'}`
      : null,
    (formData.materials ?? []).filter((row) => row.material_name?.trim()).length
      ? `${(formData.materials ?? []).filter((row) => row.material_name?.trim()).length} material${(formData.materials ?? []).filter((row) => row.material_name?.trim()).length === 1 ? '' : 's'}`
      : null,
    formData.sku?.trim() ? `SKU ${formData.sku.trim()}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <YStack flex={1} minHeight={0} width="100%" backgroundColor={ui.background}>
      <ScrollView
        flex={1}
        minHeight={0}
        width="100%"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1 }}
      >
      <YStack
        width="100%"
        maxWidth="100%"
        alignSelf="stretch"
        paddingHorizontal={isDesktop ? '$6' : '$4'}
        paddingTop={isDesktop ? '$5' : '$3'}
        paddingBottom="$6"
        gap="$4"
      >
        <ListingPublishTopBar
          ui={ui}
          title={isEditMode ? LISTING_PUBLISH_COPY.PAGE_TITLE_EDIT : LISTING_PUBLISH_COPY.PAGE_TITLE_CREATE}
          isSaving={isSaving}
          onBack={() => router.push(vendorRoutes.products)}
          onSaveDraft={() => void saveDraft()}
        />

        <ListingPublishPageHeader
          ui={ui}
          headline={stepConfig.headline}
          subtitle={stepConfig.subtitle}
        />

        <ListingPublishStepNav
          ui={ui}
          activeStep={activeStep}
          isDesktop={isDesktop}
          hiddenStepIds={hiddenStepIds}
          onSelect={(step) => {
            runStepValidation(activeStep)
            setActiveStep(step)
          }}
        />

        {isEditMode && existingSummary ? (
          <YStack
            padding="$3"
            borderRadius={12}
            borderWidth={1}
            borderColor={ui.borderSubtle}
            backgroundColor={ui.surface}
            gap="$1"
          >
            <Text fontSize={13} fontWeight="800" color={ui.text}>
              Saved on this listing
            </Text>
            <Text fontSize={13} color={ui.textSecondary}>
              {existingSummary}
              {savedVariations.length
                ? ` — ${savedVariations
                    .map((row) =>
                      [row.variation_name, row.variation_value].filter(Boolean).join(': '),
                    )
                    .filter(Boolean)
                    .join(', ')}`
                : ''}
            </Text>
          </YStack>
        ) : null}

        {activeStep === LISTING_PUBLISH_STEP_IDS.BASIC ? (
          <BasicInfoStep
            ui={ui}
            formData={formData}
            errors={displayErrors}
            onChangeType={handleChangeType}
            onUpdate={updateField}
            onAddTag={handleAddTag}
            onRemoveTag={handleRemoveTag}
            onApplyAiDraft={handleApplyAiDraft}
          />
        ) : null}

        {activeStep === LISTING_PUBLISH_STEP_IDS.DETAILS ? (
          <DetailsStep
            ui={ui}
            formData={formData}
            errors={displayErrors}
            onUpdate={updateField}
            onUpdateMetadata={updateMetadata}
          />
        ) : null}

        {activeStep === LISTING_PUBLISH_STEP_IDS.PRICING && !usesVariantPricing ? (
          <PricingStep
            ui={ui}
            formData={formData}
            errors={displayErrors}
            currencySymbol={currencySymbol}
            onUpdate={updateField}
            onUpdateMetadata={updateMetadata}
          />
        ) : null}

        {activeStep === LISTING_PUBLISH_STEP_IDS.CATEGORIES ? (
          <CategoriesStep
            ui={ui}
            formData={formData}
            errors={displayErrors}
            onToggleCategory={handleToggleCategory}
            onClearCategories={handleClearCategories}
          />
        ) : null}

        {activeStep === LISTING_PUBLISH_STEP_IDS.IMAGES ? (
          <ImagesStep
            ui={ui}
            formData={formData}
            errors={displayErrors}
            onChangeImages={handleChangeImages}
            onApplyAiDraft={handleApplyAiDraft}
          />
        ) : null}

        {activeStep === LISTING_PUBLISH_STEP_IDS.SEO ? (
          <SeoStep
            ui={ui}
            formData={formData}
            errors={displayErrors}
            shopSlug={shopSlug}
            onUpdate={updateField}
            onUpdateMetadata={updateMetadata}
          />
        ) : null}
      </YStack>
      </ScrollView>

      <ListingPublishFooter
        ui={ui}
        isDesktop={isDesktop}
        safeBottom={footerSafeBottom}
        lastSavedAt={lastSavedAt}
        isSaving={isSaving}
        isPublishing={publishProgress.isPublishing}
        showPublish={showPublish}
        existingSummary={existingSummary || null}
        onSaveDraft={() => void saveDraft()}
        onPublish={() => void publishListingNow()}
      />
    </YStack>
  )
}
