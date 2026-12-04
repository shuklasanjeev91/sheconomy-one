/** Locked brand copy for SHEconomy Rewards (0% commission / monetization-funded). */

export const REWARDS_BRAND = {
  name: 'SHEconomy Rewards',
  tagline: 'Earn everywhere. Redeem when you shop. Sellers keep 100%.',
  softLaunch:
    'Free for sellers. Rewards for members. Share to grow — we earn from ads and payments, never your commission.',
  howWeStayFree:
    'SHEconomy does not take order commission. Sellers keep 100% of their item price. Rewards are funded from ads and payment processing — never by cutting seller margins.',
  sellerPitch:
    'List free. Keep every rupee of your price. We earn when you choose ads or use payments — not by cutting your sales. Buyers earn Rewards and come back.',
  buyerPitch:
    'Cashback and ShePoints on a platform that doesn’t tax women sellers.',
  suitePitch:
    'Your activity earns ShePoints that buy from women-owned shops.',
} as const

export const REWARDS_HOW_TO_EARN = [
  {
    id: 'order',
    title: 'Shop & get delivered',
    detail: '1% cashback (max ₹100) + 10 ShePoints per ₹100 spent',
  },
  {
    id: 'invite',
    title: 'Invite friends',
    detail: '₹50 buyer / ₹200 seller referral when they succeed',
  },
  {
    id: 'cowork',
    title: 'Co-Work',
    detail: '+25 pts for 10+ min; hosts +50 pts with 2+ attendees',
  },
  {
    id: 'class',
    title: 'Finish a Class',
    detail: '+40 ShePoints per program complete',
  },
  {
    id: 'community',
    title: 'Community',
    detail: '+5 pts first post/day; +5 pts per connection (cap 10/day)',
  },
  {
    id: 'seller',
    title: 'Get your shop verified',
    detail: '+100 ShePoints once — still 0% commission',
  },
] as const
