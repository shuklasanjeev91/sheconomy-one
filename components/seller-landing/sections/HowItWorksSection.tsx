import {
  Button,
  Icons,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { BRAND_NAME } from '~/config/brand'
import { radius } from '~/config/tokens'
import { useSellerLandingLayout } from '~/components/seller-landing/useSellerLandingLayout'
import { useAppUi } from '~/lib/theme/useAppUi'

type HowItWorksSectionProps = {
  onScrollToForm: () => void
}

const STEPS = [
  {
    step: '1',
    icon: 'Shield',
    title: 'Verify & Sign Up',
    description:
      'Enter your email or phone number and verify with a quick OTP. A one-time face check confirms eligibility.',
    color: '#e05c97',
    bg: 'rgba(224,92,151,0.08)',
  },
  {
    step: '2',
    icon: 'Store',
    title: 'Set Up Your Shop',
    description:
      'Choose your category and create your branded storefront in minutes. Your shop URL is ready instantly.',
    color: '#f97316',
    bg: 'rgba(249,115,22,0.08)',
  },
  {
    step: '3',
    icon: 'TrendingUp',
    title: 'Start Selling & Growing',
    description:
      'Add products via bulk import or one by one. Start receiving orders and keep 100% of your earnings.',
    color: '#16a34a',
    bg: 'rgba(22,163,74,0.08)',
  },
] as const

export function HowItWorksSection({ onScrollToForm }: HowItWorksSectionProps) {
  const ui = useAppUi()
  const { isWideLayout: isDesktop, gutter, sectionPadY, titleSize, bodySize } = useSellerLandingLayout()

  return (
    <YStack
      paddingVertical={sectionPadY}
      paddingHorizontal={gutter}
      backgroundColor={ui.background}
    >
      <YStack maxWidth="100%" alignSelf="stretch" width="100%" gap="$8">
        {/* Heading */}
        <YStack gap="$3" alignItems="center">
          <XStack
            alignItems="center"
            gap="$2"
            backgroundColor={ui.roseSurface}
            paddingHorizontal="$3"
            paddingVertical="$1.5"
            borderRadius={radius.pill}
          >
            <Icons.Zap size={14} color={ui.brandText} />
            <Text fontSize={12} fontWeight="700" color={ui.brandText}>
              How It Works
            </Text>
          </XStack>
          <Text
            fontSize={titleSize}
            fontWeight="900"
            color={ui.text}
            textAlign="center"
          >
            Get Started in 3 Simple Steps
          </Text>
          <Text
            fontSize={bodySize}
            color={ui.textSecondary}
            textAlign="center"
            lineHeight={24}
            width="100%"
          >
            From sign-up to your first sale — the entire journey takes less than 10 minutes.
          </Text>
        </YStack>

        {/* Steps */}
        {isDesktop ? (
        <XStack
          gap="$4"
          flexDirection="row"
          alignItems="flex-start"
        >
          {STEPS.map((s, i) => {
            const IconComp = (Icons as Record<string, React.ComponentType<{ size: number; color: string }>>)[s.icon]
            return (
              <YStack key={s.step} flex={1} gap="$3" alignItems="center">
                {/* Step number + icon */}
                <YStack alignItems="center" gap="$2">
                  <YStack
                    width={56}
                    height={56}
                    borderRadius={999}
                    backgroundColor={s.bg}
                    borderWidth={2}
                    borderColor={s.color}
                    alignItems="center"
                    justifyContent="center"
                  >
                    {IconComp && <IconComp size={24} color={s.color} />}
                  </YStack>
                  <YStack
                    width={24}
                    height={24}
                    borderRadius={999}
                    backgroundColor={s.color}
                    alignItems="center"
                    justifyContent="center"
                    marginTop={-16}
                    alignSelf="flex-end"
                    marginRight={isDesktop ? -4 : 0}
                  >
                    <Text fontSize={11} fontWeight="900" color="white">
                      {s.step}
                    </Text>
                  </YStack>
                </YStack>

                <YStack gap="$1.5" alignItems="center">
                  <Text fontSize={17} fontWeight="800" color={ui.text} textAlign="center">
                    {s.title}
                  </Text>
                  <Text fontSize={14} color={ui.textSecondary} lineHeight={22} textAlign="center">
                    {s.description}
                  </Text>
                </YStack>

                {i < STEPS.length - 1 && (
                  <YStack
                    position="absolute"
                    right={-('$4' as unknown as number)}
                    top={28}
                    width={40}
                    height={2}
                    backgroundColor={ui.borderSubtle}
                  />
                )}
              </YStack>
            )
          })}
        </XStack>
        ) : (
          <YStack gap="$3" width="100%">
            {STEPS.map((s) => {
              const IconComp = (Icons as Record<string, React.ComponentType<{ size: number; color: string }>>)[s.icon]
              return (
                <XStack
                  key={s.step}
                  gap="$3"
                  alignItems="flex-start"
                  backgroundColor={ui.surface}
                  borderRadius={radius.card}
                  borderWidth={1}
                  borderColor={ui.borderSubtle}
                  padding="$4"
                >
                  <YStack
                    width={48}
                    height={48}
                    borderRadius={14}
                    backgroundColor={s.bg}
                    alignItems="center"
                    justifyContent="center"
                    flexShrink={0}
                  >
                    {IconComp && <IconComp size={22} color={s.color} />}
                  </YStack>
                  <YStack flex={1} gap="$1">
                    <Text fontSize={16} fontWeight="800" color={ui.text}>
                      {s.step}. {s.title}
                    </Text>
                    <Text fontSize={14} color={ui.textSecondary} lineHeight={22}>
                      {s.description}
                    </Text>
                  </YStack>
                </XStack>
              )
            })}
          </YStack>
        )}

        {/* CTA */}
        <YStack alignItems="center">
          <Button
            tone="primary"
            size="$5"
            borderRadius={radius.pill}
            onPress={onScrollToForm}
            width={isDesktop ? undefined : '100%'}
          >
            <XStack alignItems="center" gap="$2">
              <Text color="white" fontWeight="800" fontSize={15}>
                Apply as Seller
              </Text>
              <Icons.ArrowRight size={18} color="white" />
            </XStack>
          </Button>
          <Text fontSize={12} color={ui.textMuted} marginTop="$2">
            Takes less than 5 minutes · Free forever on {BRAND_NAME}
          </Text>
        </YStack>
      </YStack>
    </YStack>
  )
}
