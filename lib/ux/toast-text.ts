/**
 * Text normalization for `useAppToast()`.
 *
 * Kept apart from the component so it stays a plain, testable function: call
 * sites regularly forward a server string (`toast.show(result.error)`), so a
 * toast can be asked to render an undefined or blank title.
 *
 * Production customers never see error/failure toasts. Developers still do in
 * `__DEV__`.
 */
import { isDeveloperErrorVisible } from '~/lib/errors/user-facing'

export type ToastText = { title: string; message?: string }

const ERROR_TOAST_HINT =
  /\b(error|failed|failure|unable|could not|couldn['’]t|invalid|denied|unauthorized|forbidden|exception|crash|blob|went wrong|try again)\b/i

function looksLikeErrorToast(text: string): boolean {
  return !text || ERROR_TOAST_HINT.test(text)
}

/**
 * Trims both strings and promotes the message when the title is missing.
 * Returns `null` when nothing readable is left, so no card is shown at all.
 */
export function resolveToastText(
  title?: string | null,
  message?: string | null,
): ToastText | null {
  const heading = typeof title === 'string' ? title.trim() : ''
  const body = typeof message === 'string' ? message.trim() : ''
  if (!heading && !body) return null

  if (!isDeveloperErrorVisible()) {
    const combined = `${heading} ${body}`.trim()
    if (looksLikeErrorToast(combined)) return null
  }

  if (heading) return body ? { title: heading, message: body } : { title: heading }
  return { title: body }
}
