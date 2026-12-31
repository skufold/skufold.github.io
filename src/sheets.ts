import Papa from 'papaparse'
import type { Cell as ExcelCell, Workbook, Worksheet } from 'exceljs'
import { approvedUpdates, statusLabels, type Batch, type Currency, type Product, type Quote, type Row, type Update } from './pricing.ts'

export type Sheet = { title: string; headers: string[]; rows: { line: number; values: string[] }[] }
export type Column = 'sku' | 'title' | 'price' | 'cost' | 'total' | 'pack' | 'promo' | 'id' | 'variant' | 'currency'
export type Mapping = Partial<Record<Column, number>>
export type Source = { file: string; sheets: Sheet[]; index: number; map: Mapping }
export type Kind = 'products' | 'quotes' | 'check'
export const columns: Record<Column, [string, ...string[]]> = {
  sku: ['商品 SKU', '货号', 'SKU', '编码', '商品编码', 'Variant SKU', '供应商货号', '产品编码', '商品编号', '物料编码', '款号', '货品编码', '供应商SKU', 'Supplier SKU'],
  title: ['商品名称', 'Title', '名称', 'Product Title', 'Product', 'Product Name', '品名', '标题', '商品标题', '产品名称', 'Name'],
  price: ['当前售价', 'Variant Price', 'Price', '售价', '原售价', '零售价', '销售价', '销售价格', 'Retail price', '零售价格', '新售价', '批准售价'],
  cost: ['原单件成本', 'Variant Cost', 'Cost per item', 'Cost', '原成本', '原进价', '成本价', '进价', '采购价', '成本', '单件成本'],
  total: ['供应商报价', '报价', '新进价', '新成本', '新采购价', '采购价', '进价', '单价', '价格', '含税单价', '成本价', '成本', '箱价', '新单价', 'unit cost', 'supplier price', 'new cost', 'Cost', 'Cost per item', 'Price'],
  pack: ['每包件数', '件数', '每箱件数', '包装数量', '每箱数量', '包装件数', '装箱数', '原包装数', '包装数', 'Pack size', 'Units per pack', 'Units per case'],
  promo: ['临时促销', '促销', '促销标记', '是否促销', '临时优惠', 'Promo', 'Promo flag', 'Promotion'],
  id: ['商品 ID', 'ID', 'Product ID', '产品ID', '商品编号ID'],
  variant: ['变体 ID', 'Variant ID', '款式ID', '规格ID', '变体编号', '商品变体ID'],
  currency: ['币种', 'Currency', '货币', 'Currency code'],
}
export const fields: Record<Kind, Column[]> = {
  products: ['sku','price','title','cost','pack','id','variant','currency'],
  quotes: ['sku','total','title','pack','promo','currency'],
  check: ['id','variant','price','sku'],
}
export const required: Record<Kind, Column[]> = {
  products: ['sku','price'], quotes: ['sku','total'], check: ['id','variant','price'],
}
const normalized = (s: string) => s.toLowerCase().replace(/[\s._/-]/g, '').replace(/[（(](?:元|含税|人民币|cny|usd)[）)]$/i,'')
export function autoMap(sheet: Sheet, kind: Kind): Mapping {
  const headers = sheet.headers.map(normalized)
  const result: Mapping = {}
  for (const key of fields[kind]) {
    for (const alias of columns[key]) {
      const i = headers.indexOf(normalized(alias))
      if (i >= 0 && !Object.values(result).includes(i)) {
        result[key] = i
        break
      }
    }
  }
  return result
}

export function pickSheet(file: string, sheets: Sheet[], index: number, kind: Kind): Source {
  return { file, sheets, index, map: autoMap(sheets[index], kind) }
}

// Pair only an unambiguous, named companion sheet from the same workbook.
export function pairedSheet(source: Source, kind:'products'|'quotes'): Source | undefined {
  const named = kind === 'products' ? /^(店铺商品表?|products)$/i : /^(供应商报价|供应商价表|供应商报价表|supplier|quote[s]?)$/i
  const eligible = source.sheets.filter((s,i) => {
    if (i === source.index || !named.test(s.title.trim())) return false
    const map = autoMap(s,kind)
    return required[kind].every(key=>map[key]!=null)
  })
  if (eligible.length === 1) {
    return pickSheet(source.file,source.sheets,source.sheets.indexOf(eligible[0]),kind)
  }
}

type RawLine = { line: number; values: string[] }
function makeSheet(title: string, raw: RawLine[]): Sheet | undefined {
  const rows = raw.filter(r => r.values.some(v => v !== ''))
  if (rows.length < 2) return
  if (rows.length > 10001) throw new Error('单个工作表最多可处理 10,000 条记录，请分批导入。')
  if (rows.some(r => r.values.length > 500)) throw new Error('工作表列数超过 500，请先移除无关列。')
  const headers = rows[0].values
  if (rows.slice(1).some(row => row.values.slice(headers.length).some(Boolean))) {
    throw new Error(title + ' 存在超出表头的列，请保留单行表头并检查分隔符。')
  }
  return { title, headers, rows: rows.slice(1) }
}

function cellValue(cell: ExcelCell) {
  const value = cell.value
  if (value == null) return ''
  if (typeof value === 'number' && Math.abs(value) >= 1e15) {
    throw new Error(cell.address + ' 数字超过 Excel 的安全精度，请从源数据重新导出为文本格式。')
  }
  if (typeof value === 'object' && 'error' in value) return '#ERROR!'
  if (typeof value === 'object' && ('formula' in value || 'sharedFormula' in value)) {
    const cached = value.result
    if (cached == null || typeof cached === 'object') return '#ERROR!'
    return String(cached)
  }
  if (typeof value === 'number' && /^0+$/.test(cell.numFmt)) {
    return String(value).padStart(cell.numFmt.length, '0')
  }
  return cell.text.trim()
}

function excelSheet(sheet: Worksheet) {
  const raw: RawLine[] = []
  sheet.eachRow(row => {
    if (row.cellCount > 500 || raw.length > 10001) throw new Error('工作表过大，请限制在 10,000 行、500 列以内。')
    raw.push({ line: row.number, values: Array.from({length:row.cellCount}, (_, i) => cellValue(row.getCell(i+1))) })
  })
  return makeSheet(sheet.name, raw)
}

async function workbook(): Promise<Workbook> {
  const excel = (await import('exceljs')).default
  return new excel.Workbook()
}

export async function readSource(file: Pick<File, 'name'|'size'|'arrayBuffer'>, kind: Kind): Promise<Source> {
  if (file.size > 12 * 1024 * 1024) throw new Error('文件超过 12 MB，请拆分后重试。')
  const buffer = await file.arrayBuffer()
  let candidates: (Sheet | undefined)[]
  if (/\.xlsx$/i.test(file.name)) {
    const book = await workbook()
    try {
      await book.xlsx.load(buffer)
    } catch {
      throw new Error('无法读取 Excel，请检查文件是否加密，或另存为 .xlsx 再导入。')
    }
    candidates = book.worksheets.filter(s => s.state === 'visible' || !s.state).map(excelSheet)
  } else if (/\.(csv|tsv)$/i.test(file.name)) {
    const bytes = new Uint8Array(buffer)
    let text: string
    try {
      const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : 'utf-8'
      text = new TextDecoder(encoding, { fatal: true }).decode(buffer)
    } catch {
      text = new TextDecoder('gb18030').decode(buffer)
    }
    const result = Papa.parse<string[]>(text, { delimitersToGuess: [',','\t',';','|'] })
    if (result.errors.length) throw new Error('CSV 分隔符或引号有误，请检查格式，或改用 Excel 文件。')
    candidates = [makeSheet('CSV', result.data.map((row, i) => ({ line:i+1, values:row.map(v=>v.trim()) })))]
  } else throw new Error('请选择 .xlsx、.csv 或 .tsv 格式的文件。')
  const sheets = candidates.filter((s): s is Sheet => !!s)
  if (!sheets.length) throw new Error('没有找到有效数据。第一行应为表头，其后至少一行数据。')
  const preferredTitle = { products: /店铺商品|^products$/i, quotes: /供应商|报价|supplier|quote/i, check: /^products$|店铺商品/i }
  const matches = sheets.filter(s => {
    const map = autoMap(s, kind)
    return required[kind].every(k => map[k] != null)
  })
  const sheet = matches.find(s => preferredTitle[kind].test(s.title)) ?? matches[0] ?? sheets[0]
  return pickSheet(file.name, sheets, sheets.indexOf(sheet), kind)
}

function amount(raw: string, digits: number, currency?: Currency) {
  const text = raw.replaceAll('，', ',').trim()
  const money = /^(HK\$|US\$|CNY|USD|RMB|EUR|GBP|HKD|¥|￥|€|£|\$)?\s*((?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?)$/i.exec(text)
  if (!money) return NaN
  const symbols: Record<string,string> = { '¥':'CNY', '￥':'CNY', 'RMB':'CNY', 'HK$':'HKD', 'US$':'USD', '€':'EUR','£':'GBP' }
  const prefix = money[1]?.toUpperCase()
  if (currency && prefix && (prefix === '$' ? !['HKD','USD'].includes(currency) : (symbols[prefix] || prefix) !== currency)) return NaN
  const value = money[2].replaceAll(',','')
  if ((value.split('.')[1] ?? '').replace(/0+$/,'').length > digits || Number(value) >= 1e9) return NaN
  return Number(value)
}

function identifier(value: string) {
  return value.replace(/^gid:\/\/shopify\/(?:ProductVariant|Product)\//,'')
}

export function parseRows(source: Source, kind:'products', currency:Currency): Product[]
export function parseRows(source: Source, kind:'quotes', currency:Currency): Quote[]
export function parseRows(source: Source, kind:'check'): Update[]
export function parseRows(source: Source, kind:Kind, currency?:Currency) {
  const { map, sheets, index, file } = source
  const missing = required[kind].filter(k => map[k] == null)
  if (missing.length) throw new Error(file + ' 请选择列：' + missing.map(k => columns[k][0]).join('、'))
  const indexes = Object.values(map).filter(i => i != null)
  if (indexes.length !== new Set(indexes).size) throw new Error(file + ' 有一列被重复映射，请检查列选择。')
  const rows: (Product | Quote | Update)[] = []
  let lastTitle = ''
  let lastID = ''
  for (const row of sheets[index].rows) {
    const get = (k: Column) => map[k] == null ? '' : row.values[map[k]] ?? ''
    const line = row.line
    const fail = (reason: string) => { throw new Error(file + ' 第 ' + line + ' 行：' + reason) }
    const sku = get('sku')
    const id = identifier(get('id'))
    const variant = identifier(get('variant'))
    const title = get('title')
    if (id !== lastID) lastTitle = ''
    lastID = id
    if (title) lastTitle = title
    if (kind !== 'quotes' && !sku && !variant && !get('price')) continue
    if (kind !== 'check' && (!sku || sku.startsWith('#ERROR') || /^\d+\.?\d*e[+-]?\d+$/i.test(sku))) fail('请填写正确的文本 SKU。')
    if (currency && get('currency') && get('currency').toUpperCase().replace(/^RMB$/, 'CNY') !== currency) {
      fail('币种与批次币种不符，请按币种分批导入。')
    }
    const pack = get('pack') ? Number(get('pack')) : undefined
    if (pack != null && (!/^\d+$/.test(get('pack')) || !Number.isSafeInteger(pack) || pack < 1 || pack > 100000)) fail('每包件数必须为正整数。')
    if (kind === 'quotes') {
      const total = amount(get('total'), 4, currency)
      if (!(total > 0)) fail('请输入大于 0 的供应商报价，至多 4 位小数，并检查币种。')
      const flag = get('promo').toLowerCase()
      const promo = ['是','促销','临时','特价','1','true','yes','y'].includes(flag)
      if (!promo && !['','否','正常','常规','0','false','no','n'].includes(flag)) fail('临时促销请填“是”或“否”。')
      rows.push({ line, title, sku, total, pack: pack ?? 1, promo })
      continue
    }
    const price = amount(get('price'), 2, currency)
    if (!Number.isFinite(price) || (kind === 'products' && price <= 0)) fail('售价无效，请检查币种、数值和小数位。')
    if (kind === 'check') {
      if (!/^[1-9]\d{0,19}$/.test(id) || !/^[1-9]\d{0,19}$/.test(variant)) fail('需要有效的商品 ID 和变体 ID。')
      rows.push({ sku, id, variant, price })
    } else {
      const cost = get('cost') ? amount(get('cost'), 4, currency) : undefined
      if (cost != null && !Number.isFinite(cost)) fail('原单件成本无效，请检查币种和数值。')
      rows.push({ line, title: title || (id ? lastTitle : '') || sku, sku, id, variant, price, cost, pack })
    }
  }
  if (!rows.length) throw new Error(file + ' 没有可用记录，请检查表头映射。')
  return rows
}

type Cell = string | number | null | undefined
export type Table = { name: string; headers: string[]; rows: Cell[][] }
export function detailTables(batch: Batch, rows: Row[]): Table[] {
  const headers = ['报价行','店铺行','报价 SKU','店铺 SKU','商品名称','商品 ID','变体 ID','币种','原单件成本','本次报价','每包件数','新单件成本','原售价','现毛利率 (%)','目标毛利率 (%)','建议售价','批准售价','状态','提示','临时促销','异常已确认']
  function describe(row: Row) {
    const {quote, product, decision} = row
    return [quote.line, product?.line, quote.sku, product?.sku, product?.title || quote.title, product?.id,
      product?.variant, batch.settings.currency, product?.cost, quote.total, quote.pack,
      Number(row.unit.toFixed(6)), product?.price, row.currentMargin == null ? null : Number(row.currentMargin.toFixed(4)),
      batch.settings.margin, row.suggested, row.status === 'approved' ? decision.approved : null, statusLabels[row.status],
      [...row.conflicts, ...row.warnings, row.exportError].filter(Boolean).join(' '), quote.promo ? '是' : '否',
      decision.confirmed ? '是' : '']
  }
  return [
    { name: '调价复核', headers, rows: rows.map(describe) },
    { name: '异常清单', headers, rows: rows.filter(r=>r.conflicts.length || r.warnings.length || r.exportError).map(describe) },
    { name: '批次信息', headers: ['项目','值'], rows: [
      ['店铺商品',batch.name],['供应商价表',batch.source],['币种',batch.settings.currency],
      ['价格策略','单件成本 ÷ (1 − 目标毛利率)'],['目标毛利率',batch.settings.margin + '%'],
      ['报价行数',rows.length],['批准行数',rows.filter(r=>r.status === 'approved').length],
      ['批次类型',batch.demo ? '示例数据' : '本地文件'],
    ] },
  ]
}

export function updateTable(rows: Row[]): Table {
  const updates = approvedUpdates(rows)
  if (!updates.length) throw new Error('请先批准至少一项调价。')
  return { name:'Products', headers:['ID','Command','Variant ID','Variant Command','Variant Price'],
    rows: updates.map(item=>[item.id, 'UPDATE', item.variant, 'UPDATE', item.price]) }
}

export async function createFile(tables: Table[]) {
  const book = await workbook()
  for (const {name,headers,rows} of tables) {
    const sheet = book.addWorksheet(name, { views: [{state:'frozen', ySplit:1}] })
    sheet.addRow(headers)
    for (const row of rows) sheet.addRow(row.map(v => v ?? null))
    sheet.autoFilter = {from:'A1', to:{row:rows.length+1, column:headers.length}}
    const first = sheet.getRow(1)
    first.height = 26
    first.eachCell(cell => {
      cell.font = { bold:true, color:{argb:'FFFFFFFF'} }
      cell.fill = { type:'pattern', pattern:'solid', fgColor:{argb:'FF413AA0'} }
      cell.alignment = {vertical:'middle'}
    })
    headers.forEach((header, i) => {
      const col = sheet.getColumn(i+1)
      col.width = header === '提示' || header === '值' ? 56 : header === '商品名称' ? 32 : 22
      if (/^ID$|^Variant ID$|商品 ID|变体 ID|SKU/.test(header)) col.numFmt = '@'
      if (/^Variant Price$|售价/.test(header)) col.numFmt = '0.00'
    })
  }
  return book.xlsx.writeBuffer()
}

export async function download(tables: Table[], name: string) {
  const data = await createFile(tables)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([data], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  link.download = name + '.xlsx'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href), 15000)
}
