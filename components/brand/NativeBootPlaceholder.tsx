import { StyleSheet, View } from 'react-native'

/**
 * Native boot placeholder — no spinner, no brand-magenta flash.
 * Soft storefront background only while auth/onboarding state resolves.
 */
export function NativeBootPlaceholder() {
  return <View style={styles.root} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
  },
})
