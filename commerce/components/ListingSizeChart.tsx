import { useState } from 'react'

import {
  AppBottomSheet,
  Icons,
  ScrollView,
  Separator,
  Text,
  XStack,
  YStack,
} from '~/components/ui'
import type { FashionSizeChart } from '~/commerce/lib/fashion-size-chart'
import { radius } from '~/config/tokens'
import { useAppUi } from '~/lib/theme/useAppUi'

type ListingSizeChartProps = {
  chart: FashionSizeChart
  /** Compact text link next to the Size label (Myntra / Amazon). */
  linkLabel?: string
}

/** SIZE CHART link + measurement table sheet for fashion PDPs. */
export function ListingSizeChart({ chart, linkLabel = 'SIZE CHART' }: ListingSizeChartProps) {
  const ui = useAppUi()
  const [open, setOpen] = useState(false)

  return (
    <>
      <XStack
        alignItems="center"
        gap="$1"
        cursor="pointer"
        onPress={() => setOpen(true)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel="Open size chart"
      >
        <Icons.Ruler size={14} color={ui.brand} />
        <Text fontSize={12} fontWeight="700" color={ui.brand} letterSpacing={0.4}>
          {linkLabel}
        </Text>
      </XStack>

      <AppBottomSheet open={open} onOpenChange={setOpen} title={chart.title} scrollable>
        <YStack gap="$4" paddingBottom="$6" width="100%">
          <Text fontSize={13} color={ui.textSecondary}>
            {chart.unitNote}
          </Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <YStack
              minWidth="100%"
              borderWidth={1}
              borderColor={ui.borderSubtle}
              borderRadius={radius.card}
              overflow="hidden"
              backgroundColor={ui.surface}
            >
              <XStack
                backgroundColor={ui.surfaceMuted}
                borderBottomWidth={1}
                borderBottomColor={ui.panelBorder}
                minHeight={44}
                alignItems="center"
              >
                <Text
                  width={72}
                  paddingHorizontal="$3"
                  fontSize={12}
                  fontWeight="700"
                  color={ui.text}
                >
                  Size
                </Text>
                {chart.columns.map((column) => (
                  <Text
                    key={column.key}
                    width={88}
                    paddingHorizontal="$2"
                    fontSize={12}
                    fontWeight="700"
                    color={ui.text}
                    textAlign="center"
                  >
                    {column.label}
                  </Text>
                ))}
              </XStack>

              {chart.rows.map((row, index) => (
                <YStack key={row.size}>
                  <XStack minHeight={44} alignItems="center">
                    <Text
                      width={72}
                      paddingHorizontal="$3"
                      fontSize={13}
                      fontWeight="700"
                      color={ui.text}
                    >
                      {row.size}
                    </Text>
                    {chart.columns.map((column) => (
                      <Text
                        key={column.key}
                        width={88}
                        paddingHorizontal="$2"
                        fontSize={13}
                        color={ui.textSecondary}
                        textAlign="center"
                      >
                        {row.values[column.key] ?? '—'}
                      </Text>
                    ))}
                  </XStack>
                  {index < chart.rows.length - 1 ? (
                    <Separator borderColor={ui.panelBorder} />
                  ) : null}
                </YStack>
              ))}
            </YStack>
          </ScrollView>

          {chart.howToMeasure.length > 0 ? (
            <YStack gap="$2.5" width="100%">
              <Text fontSize={14} fontWeight="700" color={ui.text}>
                How to measure
              </Text>
              {chart.howToMeasure.map((tip) => (
                <XStack key={tip} gap="$2" alignItems="flex-start">
                  <Icons.Check size={13} color={ui.success} style={{ marginTop: 2 }} />
                  <Text fontSize={13} color={ui.textSecondary} flex={1} lineHeight={18}>
                    {tip}
                  </Text>
                </XStack>
              ))}
            </YStack>
          ) : null}

          <Text fontSize={12} color={ui.textMuted} lineHeight={17}>
            This is a standard size guide. Fit may vary by brand and fabric — check the product
            description for any seller-specific notes.
          </Text>
        </YStack>
      </AppBottomSheet>
    </>
  )
}
