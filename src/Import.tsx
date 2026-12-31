import { useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, ChevronDown, CirclePlay, Download, FileSpreadsheet, Info, LoaderCircle, ShieldCheck, UploadCloud, X } from 'lucide-react'
import { example } from './demo.ts'
import { columns, download, fields, pairedSheet, parseRows, pickSheet, readSource, required, type Kind, type Source } from './sheets.ts'
import { currencies, roundingLabels, type Batch, type Currency, type Rounding, type Settings } from './pricing.ts'
import { ErrorNote, message } from './common.tsx'

type FilePaneProps = {
  kind: Kind; label: string; hint: string; source?: Source; onChange: (source?: Source) => void
}

export function FilePane({kind, label, hint, source, onChange}: FilePaneProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const sheet = source?.sheets[source.index]
  async function read(file?: File) {
    if (!file) return
    const id = ++generation.current
    setBusy(true)
    setError('')
    onChange()
    try {
      const data = await readSource(file, kind)
      if (id === generation.current) onChange(data)
    } catch (err) {
      if (id === generation.current) setError(message(err))
    } finally {
      if (id === generation.current) setBusy(false)
    }
  }
  return <div className="file-pane">
    <h3>{label}</h3>
    <p className="muted">{hint}</p>
    <input type="file" aria-label={label} accept=".xlsx,.csv,.tsv" ref={fileInput} hidden
      onChange={e => { void read(e.target.files?.[0]); e.target.value='' }}/>
    {source && sheet ? <>
      <div className="file-ready">
        <FileSpreadsheet size={24}/><div><strong title={source.file}>{source.file}</strong>
          <small>{sheet.rows.length.toLocaleString()} 行数据 · {sheet.headers.length} 列</small></div>
        <button className="icon" aria-label={'移除'+label} onClick={()=>onChange()}><X size={17}/></button>
      </div>
      {source.sheets.length > 1 && <label className="mapping">工作表
        <select aria-label={label + '工作表'} value={source.index} onChange={e=>onChange(pickSheet(source.file, source.sheets, Number(e.target.value),kind))}>
          {source.sheets.map((s,i)=><option key={i} value={i}>{s.title}</option>)}
        </select>
      </label>}
      <details className="mapping-list" open={required[kind].some(k=>source.map[k] == null) || undefined}>
        <summary>检查列对应关系 <ChevronDown size={15}/></summary>
        {fields[kind].map(k=><label className="mapping" key={k}>
          <span>{columns[k][0]}{required[kind].includes(k) && <b> *</b>}</span>
          <select aria-label={label+' '+columns[k][0]} value={source.map[k] ?? ''}
            onChange={e=>onChange({...source,map:{...source.map,[k]:e.target.value === '' ? undefined : Number(e.target.value)}})}>
            <option value="">{required[kind].includes(k)?'请选择列':'忽略此列'}</option>
            {sheet.headers.map((h,i)=><option key={i} value={i}>{h || '列 ' + (i+1)} · {sheet.rows[0].values[i]?.slice(0,18) || '空'}</option>)}
          </select>
        </label>)}
      </details>
      {kind === 'products' && (source.map.id == null || source.map.variant == null) &&
        <div className="notice warn">缺少 ID 或 Variant ID，可复核价格和导出明细。生成 Matrixify 更新文件需要这两列。</div>}
    </> : <button className={'dropzone'+(drag?' over':'')} disabled={busy} onClick={()=>fileInput.current?.click()}
      onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)}
      onDrop={e=>{e.preventDefault();setDrag(false);void read(e.dataTransfer.files[0])}}>
      {busy ? <LoaderCircle className="spin"/> : <UploadCloud/>}
      <strong>{busy?'正在读取…':'选择文件或拖放到此处'}</strong>
      <small>Excel (.xlsx)、CSV、TSV · 12 MB 以内</small>
    </button>}
    <ErrorNote error={error}/>
  </div>
}

export function Rules({settings, setSettings, currency = false}:{
  settings: Settings; setSettings:(s:Settings)=>void; currency?:boolean
}) {
  return <div className="rule-inputs">
    {currency && <label>批次币种<select value={settings.currency} onChange={e=>setSettings({...settings,currency:e.target.value as Currency})}>
      {Object.entries(currencies).map(([code,symbol])=><option key={code} value={code}>{code} · {symbol}</option>)}
    </select></label>}
    <label>目标毛利率<span className="field"><input required aria-label="目标毛利率" type="number" min="0" max="95" step=".01"
      value={Number.isNaN(settings.margin) ? '' : settings.margin}
      onChange={e=>setSettings({...settings,margin:e.currentTarget.valueAsNumber})}/>%</span></label>
    <label>建议售价取整<select value={settings.rounding} onChange={e=>setSettings({...settings,rounding:e.target.value as Rounding})}>
      {Object.entries(roundingLabels).map(([id,title])=><option key={id} value={id}>{title}</option>)}
    </select></label>
  </div>
}

export const validMargin = (n: number) => Number.isFinite(n) && n >= 0 && n <= 95 && Math.abs(n*100 - Math.round(n*100)) < 1e-7

async function template() {
  const {products,quotes} = example()
  await download([
    {name:'店铺商品',headers:['ID','Variant ID','Title','Variant SKU','Variant Price','Variant Cost','每包件数'],
      rows:products.map(p=>[p.id,p.variant,p.title,p.sku,p.price,p.cost,p.pack])},
    {name:'供应商报价',headers:['货号','商品名称','供应商报价','每包件数','临时促销'],
      rows:quotes.map(q=>[q.sku,q.title,q.total,q.pack,q.promo?'是':'否'])},
  ],'SkuFold-导入模板')
}

export function TemplateButton() {
  const [saving,setSaving] = useState(false)
  const [error,setError] = useState('')
  async function save() {
    setSaving(true)
    setError('')
    try { await template() } catch(err) { setError(message(err)) } finally { setSaving(false) }
  }
  return <div className="template-action">
    <button className="text-btn" disabled={saving} onClick={save}>
      {saving?<LoaderCircle className="spin" size={16}/>:<Download size={16}/>}{saving?'正在生成…':'下载双表模板'}
    </button>
    <ErrorNote error={error}/>
  </div>
}

export function ImportPage({current, onLoad, onDemo, resume}: {
  current:Batch; onLoad:(v:Batch)=>void; onDemo:()=>void; resume?:()=>void
}) {
  const [store,setStore] = useState<Source>()
  const [supply,setSupply] = useState<Source>()
  const [settings,setSettings] = useState(current.settings)
  const [error,setError] = useState('')
  function attachStore(data?:Source) {
    setStore(data)
    setError('')
    if (data && !supply) setSupply(pairedSheet(data,'quotes'))
  }
  function attachSupply(data?:Source) {
    setSupply(data)
    setError('')
    if (data && !store) setStore(pairedSheet(data,'products'))
  }
  const sameSource = !!(store && supply && store.file === supply.file &&
    store.sheets[store.index].title === supply.sheets[supply.index].title &&
    JSON.stringify(store.sheets[store.index].rows) === JSON.stringify(supply.sheets[supply.index].rows))
  function load() {
    if (!store || !supply || sameSource) return
    try {
      const products = parseRows(store, 'products', settings.currency)
      const quotes = parseRows(supply, 'quotes', settings.currency)
      onLoad({products,quotes,settings,decisions:{},name:store.file,source:supply.file,demo:false})
    } catch (err) { setError(message(err)) }
  }
  return <div className="import-page">
    <div className="heading"><div><h1>导入调价批次</h1><p>选择店铺商品表和供应商价表，按 SKU 核对新旧价格。</p></div>
      <button className="btn" onClick={onDemo}><CirclePlay/>先体验示例</button>
    </div>
    <section className="panel import-panel">
    <div className="between intro">
      <h2>准备两份数据</h2>
      <TemplateButton/>
    </div>
    <div className="files">
      <FilePane kind="products" label="店铺商品表" hint="至少包含 SKU、当前售价。建议保留两个 ID。" source={store} onChange={attachStore}/>
      <FilePane kind="quotes" label="供应商价表" hint="至少包含 SKU、报价。整包报价请填写每包件数。" source={supply} onChange={attachSupply}/>
    </div>
    {sameSource && <ErrorNote error="两份数据指向相同的工作表，请分别选择店铺商品和供应商报价。"/>}
    {store && supply && store.sheets === supply.sheets && !sameSource && <div className="notice ok"><CheckCircle2 size={16}/>已从同一工作簿读取两张表。可在上方切换工作表，检查列对应关系。</div>}
    <p className="muted file-note">使用双表模板时选一次文件即可。首行填写列名，SKU 和 ID 请设为文本，每张表最多 10,000 行。</p>
    <h2 className="rule-title">设置定价规则</h2>
    <Rules settings={settings} setSettings={setSettings} currency/>
    <p className="muted file-note">建议售价 = 单件新进价 ÷（1 − 目标毛利率）。两份表的币种和税费口径应保持一致。</p>
    {!validMargin(settings.margin) && <ErrorNote error="请输入 0 到 95 之间的毛利率，最多两位小数。"/>}
    {!current.demo && <div className="notice warn"><Info size={16}/>开始新批次会替换当前内容，请先导出需要保留的结果。</div>}
    <ErrorNote error={error}/>
    <div className="modal-actions">
      <span className="inline muted"><ShieldCheck size={16}/>文件仅在本机处理</span>
      {resume && <button className="btn" onClick={resume}>返回当前批次</button>}
      <button className="btn primary" onClick={load} disabled={!store || !supply || sameSource || !validMargin(settings.margin)}>
        开始复核<ArrowRight size={16}/>
      </button>
    </div>
    </section>
  </div>
}
