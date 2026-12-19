import '@fontsource/figtree/400.css'
import '@fontsource/figtree/600.css'
import '@fontsource/figtree/700.css'

/**
 * Web: Figtree via self-hosted @fontsource.
 * Only first-paint weights — 500/800/900 faux-bold until idle if needed,
 * keeping critical CSS + font bytes off the LCP path.
 */
export function useAppFonts(): [boolean] {
  return [true]
}
