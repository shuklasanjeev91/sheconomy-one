import { StyleSheet, View } from 'react-native'

/**
 * Suspense / soft-nav placeholder — never a spinner.
 * Keeps the viewport painted with the storefront background so routes never
 * show a blank-white or stuck loader while chunks resolve.
 */
export function SoftLoadFallback() {
  return <View style={styles.root} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    minHeight: 240,
    backgroundColor: '#fef5f9',
  },
})
