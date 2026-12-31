import { Decimal } from 'decimal.js'

export const currencies = { CNY: '¥', USD: '$', EUR: '€', GBP: '£', HKD: 'HK$' }
export type Currency = keyof typeof currencies
export type Rounding = 'cent' | 'whole' | 'charm'
export type Status = 'pending' | 'check' | 'approved' | 'steady' | 'skipped'
export type Settings = { currency: Currency; margin: number; rounding: Rounding }
export type Product = {
  line: number
  sku: string
  title: string
  id: string
  variant: string
  price: number
  cost?: number
  pack?: number
  image?: string
}
export type Quote = {
  line: number
  sku: string
  title: string
  total: number
  pack: number
  promo: boolean
}
export type Decision = {
  matchedLine?: number
  confirmed?: boolean
  approved?: number
  skipped?: boolean
}
export type Batch = {
  products: Product[]
  quotes: Quote[]
  name: string
  source: string
  demo: boolean
  settings: Settings
  decisions: Record<number, Decision>
}
export type Row = {
  quote: Quote
  product?: Product
  unit: number
  suggested?: number
  currentMargin?: number
  status: Status
  decision: Decision
  conflicts: string[]
  warnings: string[]
  exportError: string
}
export type Update = { id: string; variant: string; price: number; sku?: string }

export const defaults: Settings = { currency: 'CNY', margin: 45, rounding: 'cent' }
export const statusLabels: Record<Status, string> = {
  pending: '待审批', check: '需核实', approved: '已批准', steady: '无需调整', skipped: '已跳过',
}
export const roundingLabels: Record<Rounding, string> = {
  cent: '向上取到分', whole: '向上取整', charm: '向上取至 .99',
}

// 货号用于查找，商品和变体 ID 用于实际写入。保留前导零，不做模糊匹配。
export const skuKey = (sku: string) => sku.trim().toUpperCase()
export function marginOf(cost: number, price: number) {
  return new Decimal(price).minus(cost).div(price).times(100).toNumber()
}

export function targetPrice(quote: Quote, settings: Settings) {
  const exact = new Decimal(quote.total).times(100).div(quote.pack)
    .div(new Decimal(100).minus(settings.margin))
  if (settings.rounding === 'whole') return exact.ceil().toNumber()
  if (settings.rounding === 'charm') return exact.plus('0.01').ceil().minus('0.01').toNumber()
  return exact.toDecimalPlaces(2, Decimal.ROUND_CEIL).toNumber()
}

export function indexBy<T>(items: T[], key: (item: T) => string) {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const id = key(item)
    const group = map.get(id)
    if (group) group.push(item)
    else map.set(id, [item])
  }
  return map
}

const validId = (id: string) => /^[1-9]\d{0,19}$/.test(id)

export function review(batch: Batch): Row[] {
  const bySku = indexBy(batch.products, p => skuKey(p.sku))
  const byVariant = indexBy(batch.products, p => p.variant)
  const byLine = new Map(batch.products.map(p => [p.line, p]))
  const matches = batch.quotes.map(quote => {
    const decision = batch.decisions[quote.line] ?? {}
    const candidates = bySku.get(skuKey(quote.sku)) ?? []
    const product = decision.matchedLine != null
      ? byLine.get(decision.matchedLine)
      : candidates.length === 1 && quote.sku ? candidates[0] : undefined
    const unit = new Decimal(quote.total).div(quote.pack).toNumber()
    return { quote, decision, product, unit, candidates }
  })
  const assigned = indexBy(matches.filter(m => m.product && !m.decision.skipped), m => String(m.product!.line))
  return matches.map(({ quote, product, decision, unit, candidates }) => {
    const conflicts: string[] = []
    const warnings: string[] = []
    let exportError = ''
    if (!product) {
      conflicts.push(candidates.length > 1 ? '同一 SKU 匹配到多个变体，请指定商品。' : '未匹配到商品，请手动选择店铺变体。')
    } else {
      if ((assigned.get(String(product.line))?.length ?? 0) > 1) {
        conflicts.push('多条报价指向同一商品，请重新匹配或跳过多余的报价。')
      }
      if (product.pack !== undefined && product.pack !== quote.pack) {
        warnings.push('包装从 ' + product.pack + ' 件变为 ' + quote.pack + ' 件。请确认换算后的单件进价。')
      }
      if (!validId(product.id) || !validId(product.variant)) {
        exportError = '缺少有效的商品 ID 或变体 ID，仅可导出复核明细。'
      } else if (byVariant.get(product.variant)?.length !== 1) {
        exportError = '店铺表中的变体 ID 重复，请先修正原表。'
      }
    }
    if (quote.promo) warnings.push('此报价为临时促销价，请确认是否用于长期定价。')
    const suggested = product ? targetPrice(quote, batch.settings) : undefined
    const currentMargin = product ? marginOf(unit, product.price) : undefined
    const below = product && new Decimal(product.price).times(quote.pack)
      .times(new Decimal(100).minus(batch.settings.margin)).lt(new Decimal(quote.total).times(100))
    let status: Status = below ? 'pending' : 'steady'
    if (decision.skipped) status = 'skipped'
    else if (conflicts.length || (warnings.length && !decision.confirmed)) status = 'check'
    else if (decision.approved != null) status = 'approved'
    return { quote, product, decision, unit, conflicts, warnings, exportError, status, suggested, currentMargin }
  })
}

export function approvedUpdates(rows: Row[]): Update[] {
  if (rows.some(row => row.decision.approved != null && row.status !== 'approved')) {
    throw new Error('已批准的报价出现新的匹配冲突，解决后再导出。')
  }
  const seen = new Set<string>()
  return rows.filter(row => row.status === 'approved').map(row => {
    const { product, decision } = row
    if (!product || row.exportError || seen.has(product.variant) || !decision.approved ||
        decision.approved === product.price || !Number.isFinite(decision.approved) || decision.approved <= 0 ||
        new Decimal(decision.approved).decimalPlaces() > 2) {
      throw new Error(row.exportError || '存在无效或重复的变体，请检查已批准项。')
    }
    seen.add(product.variant)
    return { id: product.id, variant: product.variant, price: decision.approved, sku: product.sku }
  }).sort((a, b) => a.id.localeCompare(b.id))
}

export function reconcile(expected: Update[], actual: Update[]) {
  const byVariant = indexBy(actual, item => item.variant)
  const planned = indexBy(expected, item => item.variant)
  return expected.map(item => {
    const candidates = byVariant.get(item.variant) ?? []
    const hit = candidates.length === 1 ? candidates[0] : undefined
    let result = '一致'
    if (candidates.length > 1 || planned.get(item.variant)!.length > 1) result = 'ID 重复'
    else if (!hit) result = '未找到'
    else if (hit.id !== item.id) result = '商品 ID 不符'
    else if (hit.price !== item.price) result = '价格不符'
    return { ...item, sku: item.sku || hit?.sku, actual: hit?.price, result }
  })
}
