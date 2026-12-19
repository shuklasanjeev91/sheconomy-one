/**
 * Text normalization for `useAppToast()`.
 *
 * Kept apart from the component so it stays a plain, testable function: call
 * sites regularly forward a server string (`toast.show(result.error)`), so a
 * toast can be asked to render an undefined or blank title.
 *
 * Production customers always see friendly recovery copy. Technical transport /
 * SQL detail stays __DEV__-only.
 */
import { isDeveloperErrorVisible, toUserFacingError } from '~/lib/errors/user-facing'

export type ToastText = { title: string; message?: string }

const TECHNICAL_TOAST =
  /unable to resolve data for blob|specified blob is invalid|PGRST|postgres|SQLSTATE|invalid input syntax|violates|constraint|relation |JWT|failed to fetch|fetch failed|network request failed|duplicate key|schema cache|new row for/i

function looksTechnicalToast(text: string): boolean {
  return TECHNICAL_TOAST.test(text)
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
    const safeHeading = heading
      ? looksTechnicalToast(heading)
        ? toUserFacingError(heading, 'Something went wrong')
        : heading
      : ''
    const safeBody = body
      ? looksTechnicalToast(body)
        ? toUserFacingError(body, 'Please try again shortly.')
        : body
      : ''
    if (safeHeading) return safeBody ? { title: safeHeading, message: safeBody } : { title: safeHeading }
    if (safeBody) return { title: safeBody }
    return null
  }

  if (heading) return body ? { title: heading, message: body } : { title: heading }
  return { title: body }
}
