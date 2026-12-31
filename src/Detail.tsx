import { useState } from 'react'
import { AlertTriangle, ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, CircleCheck, Info, Link2, RotateCcw, X } from 'lucide-react'
import { Badge, money, percent, Thumb } from './common.tsx'
import { currencies, marginOf, type Batch, type Decision, type Row } from './pricing.ts'

interface DetailProps {
  row: Row
  batch: Batch
  index: number
  length: number
  move: (offset: number) => void
  decide: (decision: Decision, advance?: boolean) => void
  close: () => void
}

export function Detail({ row, batch, index, length, move, decide, close }: DetailProps) {
  const { quote, product, decision, suggested, unit, warnings, conflicts, status } = row
  const { currency, margin } = batch.settings
  const moneyHere = (n?:number) => money(n,currency)
  const [mapping, setMapping] = useState(!product)
  const [search, setSearch] = useState('')
  const [checked, setChecked] = useState(!!decision.confirmed)
  const [override, setOverride] = useState(false)
  const [draft, setDraft] = useState((decision.approved ?? (status==='steady' ? product?.price : suggested))?.toFixed(2) ?? '')
  const approved = status === 'approved'
  const skipped = status === 'skipped'
  const editing = !approved && !skipped
  const price = Number(draft)
  const valid = /^\d{1,11}(\.\d{1,2})?$/.test(draft) && price > 0
  const same = product?.price === price
  const below = valid && price < (suggested ?? 0) && marginOf(unit,price) < margin
  const risky = below || (!!product && price < product.price)
  const needsCheck = warnings.length > 0 && !checked
  const canApprove = product && !mapping && !conflicts.length && valid && !same && !needsCheck && (!risky || override)
  const newMargin = valid ? marginOf(unit,price) : undefined
  const diff = product?.cost ? (unit / product.cost - 1) * 100 : null
  const caption = product?.title || quote.title || quote.sku
  const matching = mapping && editing ? batch.products.filter(p =>
    [p.sku,p.title,p.variant].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  ).sort((a,b)=>Number(b.sku===quote.sku)-Number(a.sku===quote.sku)).slice(0,20) : []
  function updatePrice(value:string) {
    setDraft(value)
    setOverride(false)
  }

  return <div className="details">
    <div className="detail-header between">
      <h2>调价详情</h2>
      <div className="inline pager">
        <button className="icon" onClick={()=>move(-1)} disabled={index<1} aria-label="上一项"><ChevronLeft/></button>
        <span>{index+1} / {length}</span>
        <button className="icon" onClick={()=>move(1)} disabled={index>=length-1} aria-label="下一项"><ChevronRight/></button>
        <button className="icon close-mobile" onClick={close} aria-label="关闭详情"><X/></button>
      </div>
    </div>
    <div className="detail-inner">
      <div className="item-top">
        <Thumb product={product}/>
        <div><h3>{caption}</h3><div className="sku">{product?.sku || quote.sku}</div><Badge status={status}/></div>
      </div>
      {editing && (mapping || conflicts.length > 0) && <div className="match">
        {conflicts.map(text=><div key={text} className="notice warn"><AlertTriangle size={16}/>{text}</div>)}
        <div className="between"><strong>匹配店铺商品</strong>
          {product && <button className="text-btn" onClick={()=>setMapping(!mapping)}>{mapping?'收起':'选择商品'}</button>}
        </div>
        {mapping && <>
          <input value={search} aria-label="查找店铺商品" placeholder="SKU、名称或变体 ID" onChange={e=>setSearch(e.target.value)}/>
          <div className="candidates">
            {matching.map(p=><button key={p.line} onClick={()=>{
              decide({matchedLine:p.line})
              setMapping(false)
              setChecked(false)
              setOverride(false)
              setDraft(suggested?.toFixed(2) ?? '')
            }}>
              <div>{p.title}<small>{p.sku} · {p.variant || '行 '+p.line}</small></div>
              <span>{moneyHere(p.price)}</span>
            </button>)}
            {!matching.length && <p className="muted">未找到商品，请更换关键词。</p>}
          </div>
        </>}
      </div>}
      {product && editing && !mapping && !conflicts.length && <button className="match-link" onClick={()=>setMapping(true)}>
        <Link2 size={14}/>{decision.matchedLine ? '已手动匹配 · '+quote.sku : '按 SKU 匹配'}<span>更改</span>
      </button>}
      {warnings.length>0 && editing && <div className="notice warn stack">
        {warnings.map(text=><span key={text}>{text}</span>)}
        <label className="checkbox-label"><input type="checkbox" checked={checked}
          onChange={e=>setChecked(e.target.checked)}/>已核实本次进价</label>
      </div>}
      {row.exportError && <div className="notice warn"><Info size={16}/>{row.exportError}</div>}
      <div className="data-block">
        <div className="between"><span>原单件进价</span><b>{moneyHere(product?.cost)}</b></div>
        <div className="between"><span>新单件进价</span><div className="inline">
          {diff != null && Math.abs(diff)>.001 && <small className={diff>0?'loss':'gain'}>{diff>0?'↑ ':'↓ '}{percent(Math.abs(diff))}</small>}
          <b title={String(unit)}>{moneyHere(unit)}</b></div>
        </div>
        {quote.pack!==1 && <div className="unit-note">每包 {currencies[currency]}{quote.total} ÷ {quote.pack} 件</div>}
        <div className="between"><span>当前售价</span><b>{moneyHere(product?.price)}</b></div>
      </div>
      {product && !skipped && <>
        <div className="adjust">
          <div className="between">
            <label htmlFor="draft">{approved?'已批准售价':'调整后售价'}</label>
            {editing && <button className="text-btn" onClick={()=>updatePrice(suggested!.toFixed(2))}>
              {price===suggested ? '建议价 ' : '采用建议价 '}{moneyHere(suggested)}
            </button>}
          </div>
          <div className={'price-field'+(approved?' locked':'')}>
            <span>{currencies[currency]}</span>
            <input id="draft" value={draft} readOnly={approved} inputMode="decimal" onChange={e=>updatePrice(e.target.value)}/>
            <span>{currency}</span>
          </div>
          {!valid && <p className="invalid">请填写大于 0 的售价，最多保留两位小数。</p>}
          {same && <p className="muted">与当前售价相同，可以直接跳过。</p>}
          {valid && risky && editing && !same && <label className="notice warn checkbox-label">
            <input type="checkbox" checked={override} onChange={e=>setOverride(e.target.checked)}/>
            确认按{below?'低于目标毛利率':'低于当前售价'}的价格执行
          </label>}
        </div>
        <div className="compare">
          <div className="between"><strong>毛利率变化</strong><span className="muted">目标 {margin}%</span></div>
          {([['调价前',row.currentMargin],['调价后',newMargin]] as const).map(([label, rate])=>
            <div key={label} className="meter">
              <span>{label}</span>
              <div><i style={{width:Math.min(100,Math.max(0,rate ?? 0))+'%'}}/><b title={'目标 '+margin+'%'} style={{left:margin+'%'}}/></div>
              <strong>{percent(rate)}</strong>
            </div>)}
          {valid && !same && <div className="margin-caption">
            <ArrowUpRight size={14} style={{transform:price < product.price?'rotate(90deg)':'none'}}/>
            <span>{moneyHere(product.price)}</span><ArrowRight size={13}/><b>{moneyHere(price)}</b>
            <span>（{price>=product.price?'+':''}{percent((price/product.price-1)*100)}）</span>
          </div>}
        </div>
      </>}
      {approved && <div className="notice ok"><CircleCheck size={16}/>此售价已纳入批准清单。</div>}
      {skipped && <div className="notice neutral">此报价已跳过，保留店铺原价。</div>}
      <div className="detail-buttons">
        {editing ? <>
          <button className="btn" onClick={()=>decide({matchedLine:decision.matchedLine,skipped:true},true)}>跳过</button>
          <button className="btn primary" disabled={!canApprove}
            onClick={()=>decide({matchedLine:decision.matchedLine,confirmed:checked,approved:price},true)}>
            <Check size={17}/>批准调价
          </button>
        </> : <button className="btn" onClick={()=>decide({matchedLine:decision.matchedLine})}><RotateCcw size={16}/>撤销{approved?'批准':'跳过'}</button>}
      </div>
      <p className="source-note">报价表第 {quote.line} 行{product && ' · 店铺表第 '+product.line+' 行'}</p>
    </div>
  </div>
}
