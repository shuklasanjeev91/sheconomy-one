import { useFonts } from 'expo-font'
import {
  Figtree_400Regular,
  Figtree_600SemiBold,
  Figtree_700Bold,
} from '@expo-google-fonts/figtree'

/** Native: load core weights only — Tamagui falls back until faces resolve. */
export function useAppFonts(): [boolean] {
  useFonts({
    Figtree_400Regular,
    Figtree_600SemiBold,
    Figtree_700Bold,
  })

  // Never block the shell on font bytes.
  return [true]
}
