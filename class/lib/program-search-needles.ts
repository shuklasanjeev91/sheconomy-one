const PROGRAM_STOP = new Set([
  'find',
  'show',
  'search',
  'class',
  'classes',
  'course',
  'courses',
  'program',
  'programs',
  'lesson',
  'lessons',
  'please',
  'want',
  'need',
  'with',
  'from',
  'that',
  'this',
])

function sanitizeFilterValue(value: string): string {
  return value.replace(/[,()\\%]/g, ' ').trim()
}

/** Keywords worth matching when someone asks for a class in a full sentence. */
export function programSearchNeedles(query: string): string[] {
  const safe = sanitizeFilterValue(query).toLowerCase()
  if (!safe) return []
  const tokens = safe
    .split(/\s+/)
    .map((token) => token.replace(/[^a-z0-9]/g, ''))
    .filter((token) => token.length >= 4 && !PROGRAM_STOP.has(token) && !/^\d+$/.test(token))
  return tokens.length ? [...new Set(tokens)] : [safe]
}
