import { AvailableOffersCard } from '~/commerce/components/AvailableOffersCard'
import { BuyerInTransitHomeStrip } from '~/commerce/components/BuyerInTransitHomeStrip'
import { BuyerPendingPaymentHomeStrip } from '~/commerce/components/BuyerPendingPaymentHomeStrip'
import { CartHomeStrip } from '~/commerce/components/CartHomeStrip'
import { CreateShopHomeStrip } from '~/commerce/components/CreateShopHomeStrip'
import { ExpiringOffersHomeStrip } from '~/commerce/components/ExpiringOffersHomeStrip'
import { SaleEventsHomeStrip } from '~/commerce/components/SaleEventsHomeStrip'
import { BuyerListingInquiryHomeStrip } from '~/commerce/components/BuyerListingInquiryHomeStrip'
import { BuyerOrderAttentionStrip } from '~/commerce/components/BuyerOrderAttentionStrip'
import { PendingReviewsHomeStrip } from '~/commerce/components/PendingReviewsHomeStrip'
import { PostPurchaseHomeStrip } from '~/commerce/components/PostPurchaseHomeStrip'
import { SavedForLaterHomeStrip } from '~/commerce/components/SavedForLaterHomeStrip'
import { VendorDraftListingsHomeStrip } from '~/commerce/components/VendorDraftListingsHomeStrip'
import { VendorLowStockHomeStrip } from '~/commerce/components/VendorLowStockHomeStrip'
import { VendorPausedListingsHomeStrip } from '~/commerce/components/VendorPausedListingsHomeStrip'
import { VendorSaleEventsHomeStrip } from '~/commerce/components/VendorSaleEventsHomeStrip'
import { VendorInquiriesHomeStrip } from '~/commerce/components/VendorInquiriesHomeStrip'
import { VendorReviewsHomeStrip } from '~/commerce/components/VendorReviewsHomeStrip'
import { VendorSetupHomeStrip } from '~/commerce/components/VendorSetupHomeStrip'
import { VendorIssuesHomeStrip } from '~/commerce/components/VendorIssuesHomeStrip'
import { VendorFulfillmentHomeStrip } from '~/commerce/components/VendorFulfillmentHomeStrip'
import { VendorSlaHomeStrip } from '~/commerce/components/VendorSlaHomeStrip'
import { WishlistPriceDropHomeStrip } from '~/commerce/components/WishlistPriceDropHomeStrip'
import { RecentlyViewedRail } from '~/commerce/components/RecentlyViewedRail'
import { ForYouHomeRail } from '~/commerce/components/ForYouHomeRail'
import { SaleEventBanner } from '~/commerce/components/SaleEventBanner'
import { SponsoredListingsRail } from '~/commerce/components/SponsoredListingsRail'
import { FollowedShopDigestEntryCard } from '~/commerce/components/FollowedShopDigestEntryCard'
import { FollowedShopsRail } from '~/commerce/components/FollowedShopsRail'
import { NearbyShopsSection, NearYouLocationChip } from '~/components/location'

/**
 * Below-fold personalization strips — lazy-loaded so home critical JS
 * stays hero + categories only.
 */
export function HomePersonalizationRails() {
  return (
    <>
      <SaleEventBanner inset />
      <SaleEventsHomeStrip inset />
      <AvailableOffersCard
        title="Offers for you"
        maxItems={8}
        layout="row"
        bordered={false}
        inset
      />
      <ExpiringOffersHomeStrip inset />
      <RecentlyViewedRail inset />
      <ForYouHomeRail inset />
      <SponsoredListingsRail placement="commerce_home" limit={2} inset />
      <CartHomeStrip inset />
      <WishlistPriceDropHomeStrip inset />
      <SavedForLaterHomeStrip inset />
      <PendingReviewsHomeStrip inset />
      <CreateShopHomeStrip inset />
      <VendorSaleEventsHomeStrip inset />
      <VendorSlaHomeStrip inset />
      <VendorFulfillmentHomeStrip inset />
      <VendorIssuesHomeStrip inset />
      <VendorReviewsHomeStrip inset />
      <VendorInquiriesHomeStrip inset />
      <VendorSetupHomeStrip inset />
      <VendorLowStockHomeStrip inset />
      <VendorDraftListingsHomeStrip inset />
      <VendorPausedListingsHomeStrip inset />
      <BuyerListingInquiryHomeStrip inset />
      <PostPurchaseHomeStrip inset />
      <BuyerOrderAttentionStrip inset />
      <BuyerInTransitHomeStrip inset />
      <BuyerPendingPaymentHomeStrip inset />
      <FollowedShopDigestEntryCard inset />
      <FollowedShopsRail inset />
      <NearYouLocationChip />
      <NearbyShopsSection />
    </>
  )
}
