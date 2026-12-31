import { defaults, type Batch, type Product } from './pricing.ts'

const catalog: [string, string, string, number, number, number, number?, boolean?][] = [
  ['amber', '暮光蘑菇台灯', 'LT-1001', 169, 89, 104.5],
  ['sage', '松石绿单人沙发', 'CH-2042', 1299, 680, 759],
  ['vase', '素白陶瓷花瓶', 'VA-3120', 129, 59, 324, 4],
  ['stool', '榉木圆边几', 'TB-1086', 399, 210, 247.5],
  ['denim', '海盐蓝马克杯', 'MG-5012', 79, 42, 36],
  ['clock', '原木静音座钟', 'CK-6001', 219, 116, 132],
  ['rust', '赤陶橙单人沙发', 'CH-2048', 1299, 680, 580, 1, true],
  ['oat', '燕麦色马克杯', 'MG-5013', 79, 41, 48.4],
  ['pine', '松针绿蘑菇台灯', 'LT-1002', 189, 89, 99],
  ['walnut', '胡桃木圆边几', 'TB-1089', 459, 236, 269.5],
  ['ocean', '湖蓝陶瓷花瓶', 'VA-3122', 139, 67, 89.1],
  ['brick', '砖红色马克杯', 'MG-5015', 89, 40, 44],
]

export function example(): Batch {
  const products: Product[] = catalog.map(([image, title, sku, price, cost], i) => ({
    line: i + 2, image, title, sku, price, cost, pack: 1,
    id: String(8120000000100 + i), variant: String(41230000000000 + i),
  }))
  const quotes = catalog.map(([, title, sku, , , total, pack = 1, promo = false], i) =>
    ({ title, sku: i === 10 ? 'VA-3122-B' : sku, total, pack, promo, line: i + 2 }))
  return {
    products, quotes, name: '木屿家居', source: '春季供应商报价', demo: true,
    settings: { ...defaults }, decisions: { 5: { approved: 450 }, 9: { approved: 88 } },
  }
}
