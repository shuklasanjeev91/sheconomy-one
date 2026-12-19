/**
 * Fashion size charts for PDP (Amazon / Myntra style).
 * Charts are standard Indian retail measurements in inches unless noted.
 */

export type SizeChartColumn = {
  key: string
  label: string
}

export type SizeChartRow = {
  size: string
  values: Record<string, string>
}

export type FashionSizeChart = {
  title: string
  unitNote: string
  columns: SizeChartColumn[]
  rows: SizeChartRow[]
  howToMeasure: string[]
}

const APPAREL_KEYWORDS = [
  'fashion',
  'clothing',
  'apparel',
  'dress',
  'wear',
  'saree',
  'sari',
  'kurti',
  'kurta',
  'lehenga',
  'blouse',
  'dupatta',
  'salwar',
  'anarkali',
  'sherwani',
  'shirt',
  'top',
  'tee',
  't-shirt',
  'tshirt',
  'jeans',
  'trouser',
  'pant',
  'skirt',
  'gown',
  'jacket',
  'coat',
  'sweater',
  'hoodie',
  'ethnic',
  'western wear',
  'activewear',
  'lingerie',
  'nightwear',
  'sleepwear',
  'suit',
  'blazer',
  'jumpsuit',
  'romper',
  'garment',
  'attire',
  'outfit',
]

const FOOTWEAR_KEYWORDS = [
  'footwear',
  'shoe',
  'sandal',
  'sneaker',
  'heel',
  'boot',
  'slipper',
  'flip flop',
  'loafer',
]

const BOTTOMS_KEYWORDS = [
  'jeans',
  'trouser',
  'pant',
  'skirt',
  'short',
  'legging',
  'palazzo',
  'bottom',
]

const MENS_KEYWORDS = ['men', 'mens', 'man', 'boys', 'boy', 'male', 'sherwani', 'shirt']

const SIZE_GROUP_PATTERN =
  /^(select\s+)?(size|sizes|uk(\s*size)?|us(\s*size)?|eu(\s*size)?|in(\s*size)?|apparel\s*size|clothing\s*size|available\s*sizes?)(\s*\/.*)?$/i

/** Variation axes that contain "size" but are not apparel fit (pack weight, canvas, etc.). */
const NON_APPAREL_SIZE_GROUP =
  /\b(pack|net\s*weight|weight|volume|quantity|count|kit|units|system)\b|\b(canvas|box|bead|binder|bindi|jar|pot|print|frame|paper|photo|diameter|memory|disk|storage)\b/i

function matchesKeywords(haystack: string, keywords: string[]): boolean {
  const value = haystack.toLowerCase()
  return keywords.some((keyword) => {
    const escaped = keyword.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?:^|[^a-z0-9])${escaped}s?(?=$|[^a-z0-9])`, 'i').test(value)
  })
}

/** True when the listing category is fashion apparel or footwear. */
export function isFashionCategory(category?: string | null): boolean {
  const value = String(category || '').toLowerCase().trim()
  if (!value) return false
  return matchesKeywords(value, APPAREL_KEYWORDS) || matchesKeywords(value, FOOTWEAR_KEYWORDS)
}

/** True when a variation axis is an apparel/footwear size selector. */
export function isSizeVariationGroup(name?: string | null): boolean {
  const value = String(name || '').trim()
  if (!value) return false
  if (SIZE_GROUP_PATTERN.test(value)) return true
  if (!/\bsize\b/i.test(value)) return false
  if (NON_APPAREL_SIZE_GROUP.test(value)) return false
  return true
}

/**
 * Show the generic size chart whenever the listing has a size selector.
 * Seller-uploaded charts are not required — we always fall back to the
 * standard guide (category only picks which template).
 */
export function shouldShowSizeChart(opts: {
  category?: string | null
  hasSizeGroup?: boolean
}): boolean {
  return Boolean(opts.hasSizeGroup)
}

const WOMEN_TOPS: FashionSizeChart = {
  title: 'Size chart',
  unitNote: 'Body measurements in inches',
  columns: [
    { key: 'bust', label: 'Bust' },
    { key: 'waist', label: 'Waist' },
    { key: 'hip', label: 'Hip' },
  ],
  rows: [
    { size: 'XS', values: { bust: '32', waist: '24', hip: '34' } },
    { size: 'S', values: { bust: '34', waist: '26', hip: '36' } },
    { size: 'M', values: { bust: '36', waist: '28', hip: '38' } },
    { size: 'L', values: { bust: '38', waist: '30', hip: '40' } },
    { size: 'XL', values: { bust: '40', waist: '32', hip: '42' } },
    { size: 'XXL', values: { bust: '42', waist: '34', hip: '44' } },
    { size: '3XL', values: { bust: '44', waist: '36', hip: '46' } },
  ],
  howToMeasure: [
    'Bust — measure around the fullest part of your bust, keeping the tape parallel to the floor.',
    'Waist — measure around the narrowest part of your waist.',
    'Hip — measure around the fullest part of your hips.',
  ],
}

const WOMEN_BOTTOMS: FashionSizeChart = {
  title: 'Size chart',
  unitNote: 'Body measurements in inches',
  columns: [
    { key: 'waist', label: 'Waist' },
    { key: 'hip', label: 'Hip' },
    { key: 'inseam', label: 'Inseam' },
  ],
  rows: [
    { size: '26', values: { waist: '26', hip: '34', inseam: '30' } },
    { size: '28', values: { waist: '28', hip: '36', inseam: '30' } },
    { size: '30', values: { waist: '30', hip: '38', inseam: '30' } },
    { size: '32', values: { waist: '32', hip: '40', inseam: '30' } },
    { size: '34', values: { waist: '34', hip: '42', inseam: '30' } },
    { size: '36', values: { waist: '36', hip: '44', inseam: '30' } },
    { size: 'XS', values: { waist: '24', hip: '34', inseam: '30' } },
    { size: 'S', values: { waist: '26', hip: '36', inseam: '30' } },
    { size: 'M', values: { waist: '28', hip: '38', inseam: '30' } },
    { size: 'L', values: { waist: '30', hip: '40', inseam: '30' } },
    { size: 'XL', values: { waist: '32', hip: '42', inseam: '30' } },
    { size: 'XXL', values: { waist: '34', hip: '44', inseam: '30' } },
  ],
  howToMeasure: [
    'Waist — measure around the narrowest part of your waist.',
    'Hip — measure around the fullest part of your hips.',
    'Inseam — measure from the crotch seam to the bottom of the leg.',
  ],
}

const MENS_TOPS: FashionSizeChart = {
  title: 'Size chart',
  unitNote: 'Body measurements in inches',
  columns: [
    { key: 'chest', label: 'Chest' },
    { key: 'waist', label: 'Waist' },
    { key: 'shoulder', label: 'Shoulder' },
  ],
  rows: [
    { size: 'S', values: { chest: '36', waist: '30', shoulder: '16.5' } },
    { size: 'M', values: { chest: '38', waist: '32', shoulder: '17' } },
    { size: 'L', values: { chest: '40', waist: '34', shoulder: '17.5' } },
    { size: 'XL', values: { chest: '42', waist: '36', shoulder: '18' } },
    { size: 'XXL', values: { chest: '44', waist: '38', shoulder: '18.5' } },
    { size: '3XL', values: { chest: '46', waist: '40', shoulder: '19' } },
  ],
  howToMeasure: [
    'Chest — measure around the fullest part of your chest.',
    'Waist — measure around your natural waistline.',
    'Shoulder — measure from shoulder point to shoulder point across the back.',
  ],
}

const FOOTWEAR: FashionSizeChart = {
  title: 'Size chart',
  unitNote: 'Shoe size conversion',
  columns: [
    { key: 'uk', label: 'UK' },
    { key: 'eu', label: 'EU' },
    { key: 'us', label: 'US' },
    { key: 'cm', label: 'Foot (cm)' },
  ],
  rows: [
    { size: '3', values: { uk: '3', eu: '36', us: '5', cm: '22.5' } },
    { size: '4', values: { uk: '4', eu: '37', us: '6', cm: '23.5' } },
    { size: '5', values: { uk: '5', eu: '38', us: '7', cm: '24' } },
    { size: '6', values: { uk: '6', eu: '39', us: '8', cm: '25' } },
    { size: '7', values: { uk: '7', eu: '40', us: '9', cm: '25.5' } },
    { size: '8', values: { uk: '8', eu: '41', us: '10', cm: '26.5' } },
    { size: '9', values: { uk: '9', eu: '42', us: '11', cm: '27.5' } },
    { size: '10', values: { uk: '10', eu: '43', us: '12', cm: '28' } },
    { size: '11', values: { uk: '11', eu: '44', us: '13', cm: '29' } },
  ],
  howToMeasure: [
    'Place your foot on a flat surface and measure from heel to the tip of your longest toe.',
    'Measure both feet and use the larger measurement.',
    'If you are between sizes, choose the larger size for comfort.',
  ],
}

function normalizeSizeLabel(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/^UK\s*/i, '')
    .replace(/^US\s*/i, '')
    .replace(/^EU\s*/i, '')
    .replace(/^SIZE\s*/i, '')
    .replace(/\s+/g, '')
}

function pickBaseChart(category?: string | null, sizeValues: string[] = []): FashionSizeChart {
  const haystack = `${category || ''} ${sizeValues.join(' ')}`.toLowerCase()
  if (matchesKeywords(haystack, FOOTWEAR_KEYWORDS)) return FOOTWEAR
  if (matchesKeywords(haystack, BOTTOMS_KEYWORDS)) return WOMEN_BOTTOMS
  if (matchesKeywords(haystack, MENS_KEYWORDS)) return MENS_TOPS

  // Numeric waist sizes → bottoms chart
  const numericHeavy = sizeValues.filter((v) => /^\d{2,3}$/.test(normalizeSizeLabel(v))).length
  if (numericHeavy >= Math.max(2, Math.ceil(sizeValues.length / 2))) return WOMEN_BOTTOMS

  return WOMEN_TOPS
}

/**
 * Build a size chart for the listing. Prefer rows that match available sizes
 * when enough of them map; otherwise show the full standard chart.
 */
export function resolveFashionSizeChart(
  category?: string | null,
  sizeValues: string[] = [],
): FashionSizeChart {
  const base = pickBaseChart(category, sizeValues)
  if (!sizeValues.length) return base

  const wanted = new Set(sizeValues.map(normalizeSizeLabel).filter(Boolean))
  const matched = base.rows.filter((row) => wanted.has(normalizeSizeLabel(row.size)))

  if (matched.length >= Math.min(2, sizeValues.length)) {
    return { ...base, rows: matched }
  }

  // Footwear: match by UK column too
  if (base === FOOTWEAR) {
    const byUk = base.rows.filter(
      (row) => wanted.has(normalizeSizeLabel(row.values.uk || row.size)),
    )
    if (byUk.length >= 2) return { ...base, rows: byUk }
  }

  return base
}
