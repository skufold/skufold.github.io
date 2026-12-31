import { test } from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../src/demo.ts'
import { approvedUpdates, defaults, reconcile, review, targetPrice, type Quote } from '../src/pricing.ts'
import { createFile, detailTables, pairedSheet, parseRows, pickSheet, readSource, updateTable } from '../src/sheets.ts'

function file(name: string, contents: string | ArrayBuffer) {
  return new File([contents],name)
}
const quote: Quote = { line:2, title:'A', sku:'A', total:69, pack:1, promo:false }

test('target uses gross margin and rounds upwards, including the .99 boundary',()=>{
  assert.equal(targetPrice(quote,{...defaults,margin:40}),115)
  assert.equal(targetPrice({...quote,total:81,pack:4},{...defaults,margin:40}),33.75)
  assert.equal(targetPrice({...quote,total:1.99},{...defaults,margin:0,rounding:'charm'}),1.99)
  assert.equal(targetPrice({...quote,total:1.991},{...defaults,margin:0,rounding:'charm'}),2.99)
  assert.equal(targetPrice({...quote,total:8},{...defaults,margin:40,rounding:'whole'}),14)
})

test('pack size changes, sales and missing products require review',()=>{
  const batch=example()
  const rows=review(batch)
  assert.equal(rows[2].unit,81)
  assert.deepEqual(rows.filter(r=>r.status==='check').map(r=>r.quote.line),[4,8,12])
  assert.equal(rows[0].suggested,190)
  assert.equal(rows[4].status,'steady')
  batch.decisions[4]={confirmed:true,approved:148}
  batch.decisions[12]={matchedLine:12,approved:162}
  assert.equal(approvedUpdates(review(batch)).length,4)
})

test('ambiguous SKU and duplicate quotes stay blocked until resolved',()=>{
  const batch=example()
  batch.products.push({...batch.products[0],line:15,variant:'938'})
  assert.match(review(batch)[0].conflicts.join(),/多个变体/)
  batch.decisions[2]={matchedLine:15}
  assert.equal(review(batch)[0].status,'pending')
  batch.quotes.push({...batch.quotes[0],line:17})
  batch.decisions[17]={matchedLine:15}
  assert.equal(review(batch)[0].status,'check')
  batch.decisions[17]={skipped:true}
  assert.equal(review(batch)[0].status,'pending')
})

test('missing, duplicate and imprecise identifiers cannot produce a partial update',()=>{
  for(const invalid of ['',example().products[0].variant,'4.123e13']){
    const batch=example()
    batch.products[3].variant=invalid
    assert.throws(()=>updateTable(review(batch)),/ID/)
  }
})

test('a new collision on an already approved product stops an incomplete export',()=>{
  const batch=example()
  batch.decisions[12]={matchedLine:5}
  assert.throws(()=>updateTable(review(batch)),/匹配冲突/)
  batch.decisions[12]={skipped:true}
  assert.equal(updateTable(review(batch)).rows.length,2)
})

test('CSV preserves identifiers, BOM and embedded commas and currency checks',async()=>{
  const store=await readSource(file('shop.csv','\uFEFFID,Variant ID,Variant SKU,Title,Variant Price,Variant Cost\r\n123,456,007,"Cup, blue","1,299.30",70.1'),'products')
  const item=parseRows(store,'products','USD')[0]
  assert.deepEqual([item.sku,item.id,item.variant,item.title,item.price,item.cost],['007','123','456','Cup, blue',1299.30,70.1])
  const quotes=await readSource(file('seller.csv','货号;报价;每包件数;临时促销;币种\n007;95;4;是;CNY'),'quotes')
  assert.equal(parseRows(quotes,'quotes','CNY')[0].promo,true)
  assert.throws(()=>parseRows(quotes,'quotes','USD'),/币种/)
})

test('invalid prices, pack sizes, missing columns and repeated mappings give explicit errors',async()=>{
  for (const line of ['x,0,1','a,1,-1','b,NaN,2','c,£90,1','d,12,1.2']) {
    const supply=await readSource(file('list.csv','sku,报价,包装数\n'+line),'quotes')
    assert.throws(()=>parseRows(supply,'quotes','CNY'),/第 2 行/)
  }
  const unmapped=await readSource(file('s.csv','sku,myPrice\nx,45'),'quotes')
  assert.throws(()=>parseRows(unmapped,'quotes','USD'),/请选择/)
  unmapped.map.total=0
  assert.throws(()=>parseRows(unmapped,'quotes','USD'),/重复/)
  unmapped.map.total=1
  assert.equal(parseRows(unmapped,'quotes','USD')[0].total,45)
})

test('the Matrixify workbook roundtrips only approved IDs, explicit UPDATE operations and submitted prices',async()=>{
  const batch=example()
  batch.decisions[2]={approved:199.99}
  const rows=review(batch)
  const table=updateTable(rows)
  assert.deepEqual(table.headers,['ID','Command','Variant ID','Variant Command','Variant Price'])
  assert.equal(table.rows.length,3)
  assert.ok(table.rows.every(r=>r[1]==='UPDATE' && r[3]==='UPDATE'))
  const bytes=await createFile([table])
  const input=await readSource(file('updates.xlsx',bytes),'check')
  const actual=parseRows(input,'check')
  assert.equal(actual[0].price,199.99)
  assert.equal(actual[0].variant,batch.products[0].variant)
  assert.ok(reconcile(approvedUpdates(rows),actual).every(x=>x.result==='一致'))
  const detail=await readSource(file('report.xlsx',await createFile(detailTables(batch,rows))),'check')
  assert.equal(detail.sheets.length,3)
  assert.equal(detail.sheets[0].rows.length,12)
  assert.equal(detail.sheets[1].rows.length,3)
})

test('one Excel workbook can supply both data sets and formula-like text stays literal',async()=>{
  const data=await createFile([
    {name:'店铺商品',headers:['ID','Variant ID','SKU','Title','Variant Price','Variant Cost'],rows:[['9001','9002','007','=1+2',99.99,40]]},
    {name:'供应商报价',headers:['货号','报价'],rows:[['007',60]]},
  ])
  const source=await readSource(file('双表.xlsx',data),'quotes')
  assert.equal(source.index,1)
  assert.equal(parseRows(source,'quotes','CNY')[0].total,60)
  const store=pickSheet('双表.xlsx',source.sheets,0,'products')
  assert.equal(parseRows(store,'products','CNY')[0].title,'=1+2')
  assert.equal(pairedSheet(store,'quotes')?.index,1)
  assert.equal(pairedSheet(source,'products')?.index,0)
  assert.equal(pairedSheet({...store,sheets:[store.sheets[0]]},'quotes'),undefined)
  const duplicate={...store.sheets[1],title:'供应商价表'}
  assert.equal(pairedSheet({...store,sheets:[...store.sheets,duplicate]},'quotes'),undefined)
})

test('discrepancies distinguish missing, duplicate, reassigned, and wrong-price variants',()=>{
  const wanted=[1,2,3,4,5].map(n=>({id:'1',variant:String(n),price:12}))
  const actual=[wanted[0],wanted[1],wanted[1],{...wanted[2],id:'2'},{...wanted[3],price:0}]
  assert.deepEqual(reconcile(wanted,actual).map(r=>r.result),['一致','ID 重复','商品 ID 不符','价格不符','未找到'])
})
