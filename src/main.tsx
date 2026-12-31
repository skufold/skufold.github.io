import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AlertTriangle, ArrowDown, ArrowUp, Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight,
  CircleCheck, CircleHelp, ClipboardCheck, Clock3, Download, FileSpreadsheet, ListFilter, PackageSearch,
  Pencil, Search, ShieldCheck, Store, Target, Upload, X } from 'lucide-react'
import { type Batch, type Decision, type Row, type Status, review, statusLabels } from './pricing.ts'
import { Badge, Modal, money, percent, Thumb } from './common.tsx'
import { example } from './demo.ts'
import { Detail } from './Detail.tsx'
import { ImportDialog } from './Import.tsx'
import { CheckPage, ExportDialog, Guide, SettingsDialog } from './Panels.tsx'
import '@fontsource-variable/inter/wght.css'
import './style.css'

type Filter = 'all' | Status
type SheetDialog = 'import'|'export'|'settings'|'help'|'bulk'|null
const filters = Object.keys(statusLabels) as Status[]
const perPage = 10
const rowId = (r: Row) => r.quote.line
const buckets = [
  { id:'pending', icon:Clock3 },
  { id:'check', icon:AlertTriangle },
  { id:'approved', icon:CircleCheck },
] as const

function App() {
  const [batch,setBatch]=useState<Batch>(example)
  const [page,setPage]=useState<'review'|'verify'>('review')
  const [dialog,setDialog]=useState<SheetDialog>(null)
  const [selected,setSelected]=useState(2)
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState<Filter>('all')
  const [offset,setOffset]=useState(0)
  const [drawer,setDrawer]=useState(false)
  const [checked,setChecked]=useState<number[]>([])
  const [toast,setToast]=useState('')
  const [version,setVersion]=useState(0)
  const [previous,setPrevious]=useState<{batch:Batch;line:number}>()
  const timer=useRef<number>(undefined)
  const allBox=useRef<HTMLInputElement>(null)
  const panel=useRef<HTMLElement>(null)
  const rows=useMemo(()=>review(batch),[batch])
  const normalized=query.trim().toLowerCase()
  const visible=useMemo(()=>rows.filter(r=>(filter==='all' || r.status===filter) &&
    (!normalized || [r.product?.title,r.product?.sku,r.product?.variant,r.quote.sku,r.quote.title]
      .some(value=>value?.toLowerCase().includes(normalized)))),[filter,normalized,rows])
  const start=Math.min(offset,Math.floor(Math.max(0,visible.length-1)/perPage)*perPage)
  const displayed=visible.slice(start,start+perPage)
  const active=displayed.find(r=>rowId(r)===selected) ?? displayed[0]
  const index=visible.indexOf(active)
  const bulkIds=displayed.filter(r=>r.status==='pending' && !r.warnings.length).map(rowId)
  const currentChecks=bulkIds.filter(id=>checked.includes(id))
  const counts=Object.fromEntries(filters.map(id=>[id,rows.filter(r=>r.status===id).length]))
  const showMoney=(amount?:number)=>money(amount,batch.settings.currency)
  const close=()=>setDialog(null)
  function notify(text:string) {
    window.clearTimeout(timer.current)
    setToast(text)
    timer.current=window.setTimeout(()=>setToast(''),4200)
  }
  useEffect(()=>{
    if (allBox.current) allBox.current.indeterminate=currentChecks.length>0 && currentChecks.length!==bulkIds.length
  },[currentChecks.length,bulkIds.length,page])
  useEffect(()=>{
    if (!drawer) return
    function escape(e:KeyboardEvent) {
      if (e.key==='Escape' && !document.querySelector('dialog[open]')) setDrawer(false)
    }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[drawer])
  useEffect(()=>{
    if (batch.demo) return
    function guard(event:BeforeUnloadEvent) { event.preventDefault(); event.returnValue=true }
    window.addEventListener('beforeunload',guard)
    return ()=>window.removeEventListener('beforeunload',guard)
  },[batch.demo])
  function selectFilter(next:Filter, search=query) {
    setFilter(next)
    setQuery(search)
    setOffset(0)
    setSelected(-1)
    setChecked([])
    setDrawer(false)
  }
  function load(next:Batch) {
    setBatch(next)
    setPage('review')
    selectFilter('all','')
    setVersion(n=>n+1)
    setPrevious(undefined)
    setDialog(null)
    setToast('')
    window.scrollTo(0,0)
  }
  function go(i:number,open=false) {
    if (i<0 || i>=visible.length) return
    const newOffset=Math.floor(i/perPage)*perPage
    if (newOffset!==start) setChecked([])
    setSelected(rowId(visible[i]))
    setOffset(newOffset)
    if(open && window.matchMedia('(max-width: 1040px)').matches) setDrawer(true)
    if(panel.current) panel.current.scrollTop=0
  }
  function decide(change:Decision, advance=false) {
    const line=rowId(active)
    const next={...batch.decisions,[line]:change}
    setPrevious({batch,line})
    setBatch({...batch,decisions:next})
    setChecked([])
    if (advance) {
      const target=visible.slice(index+1).concat(visible.slice(0,index)).find(r=>r.status==='pending' || r.status==='check')
      if (target) {
        const i=visible.indexOf(target)
        setOffset(Math.floor((filter!=='all' && i>index?i-1:i)/perPage)*perPage)
        setSelected(rowId(target))
      }
      setDrawer(false)
    }
    notify(change.skipped?'已跳过此报价':change.approved?'已批准调价 · '+showMoney(change.approved):
      change.matchedLine!==active.decision.matchedLine?'已更新商品匹配':'已撤销操作')
  }
  function approveSelected() {
    const next={...batch.decisions}
    for (const row of displayed) {
      if(currentChecks.includes(rowId(row))) next[rowId(row)]={...row.decision,approved:row.suggested}
    }
    setPrevious({batch,line:rowId(active)})
    setBatch({...batch,decisions:next})
    setChecked([])
    notify('已按建议价批准 '+currentChecks.length+' 项')
    close()
  }
  function undo() {
    if (!previous) return
    const line=previous.line
    const idx=previous.batch.quotes.findIndex(q=>q.line===line)
    setBatch(previous.batch)
    selectFilter('all','')
    setOffset(Math.floor(Math.max(0,idx)/perPage)*perPage)
    setSelected(line)
    setPrevious(undefined)
    setToast('')
  }
  function switchPage(view:'review'|'verify') {
    setPage(view)
    setDrawer(false)
    setToast('')
    window.scrollTo(0,0)
  }

  return <>
    <header className="site-head">
      <div className="wrap topbar">
        <button className="brand" aria-label="SkuFold 调价工作台" onClick={()=>switchPage('review')}>
          <img src="./brand.png" alt=""/>SkuFold
        </button>
        <nav>
          <button aria-current={page==='review'?'page':undefined} onClick={()=>switchPage('review')}>
            <ClipboardCheck/>调价复核
          </button>
          <button aria-current={page==='verify'?'page':undefined} onClick={()=>switchPage('verify')}>
            <PackageSearch/>价格回查
          </button>
        </nav>
        <div className="top-end">
          <span className="inline privacy" title="表格数据在本机处理，刷新前请导出结果"><ShieldCheck size={16}/>本地处理</span>
          <button className="inline help" onClick={()=>setDialog('help')}><CircleHelp size={17}/>使用指南</button>
        </div>
      </div>
    </header>
    <main className="wrap">
      {page==='verify' && <CheckPage key={version} rows={rows} demo={batch.demo}/>}
      {page==='review' && <>
        <div className="heading">
          <div className="heading-text">
            <div className="inline"><h1>调价工作台</h1>{batch.demo && <span className="demo">示例数据</span>}</div>
            <div className="sources">
              <Store size={15}/><span title={batch.name}>{batch.name}</span><i>/</i>
              <FileSpreadsheet size={15}/><span title={batch.source}>{batch.source}</span><i>·</i>{batch.settings.currency}
            </div>
          </div>
          <div className="buttons">
            <button className="btn" onClick={()=>setDialog('import')}><Upload/>导入文件</button>
            <button className="btn primary" onClick={()=>setDialog('export')}><Download/>导出结果</button>
          </div>
        </div>
        <div className="summary-grid">
          {buckets.map(({id,icon:Icon})=>
            <button key={id} className={'metric '+id} aria-pressed={filter===id} onClick={()=>selectFilter(filter===id?'all':id,'')}>
              <span className="tile-icon"><Icon/></span>
              <span className="metric-text"><span>{statusLabels[id]}</span><b>{counts[id].toLocaleString()}</b></span>
              <span className="metric-action">{filter===id?<X/>:<ChevronRight/>}</span>
            </button>)}
          <button className="metric settings" onClick={()=>setDialog('settings')}>
            <span className="tile-icon"><Target/></span>
            <span className="metric-text"><span>目标毛利率</span><b>{batch.settings.margin}<em>%</em></b></span>
            <span className="metric-action"><Pencil/></span>
          </button>
        </div>

        <div className="work-grid">
          <section className="panel list-panel">
            <div className="list-header between">
              <div className="inline"><h2>商品明细</h2><span className="count">{visible.length}</span></div>
              <div className="tools">
                <div className="search"><Search size={16}/><input aria-label="搜索商品" placeholder="搜索商品或 SKU" value={query}
                  onChange={e=>selectFilter(filter,e.target.value)}/>
                  {query && <button onClick={()=>selectFilter(filter,'')} aria-label="清空搜索"><X size={15}/></button>}
                </div>
                <label className="filter"><ListFilter size={16}/><span>{filter==='all'?'全部状态':statusLabels[filter]}</span><ChevronDown size={14}/>
                  <select aria-label="筛选状态" value={filter} onChange={e=>selectFilter(e.target.value as Filter)}>
                    <option value="all">全部状态</option>
                    {filters.map(key=><option key={key} value={key}>{statusLabels[key]} · {counts[key]}</option>)}
                  </select>
                </label>
              </div>
            </div>
            {currentChecks.length>0 && <div className="bulk between"><span>已选 {currentChecks.length} 项</span>
              <div className="inline"><button onClick={()=>setChecked([])}>取消选择</button>
                <button className="text-btn" onClick={()=>setDialog('bulk')}><CheckCheck size={16}/>批量批准</button>
              </div></div>}
            <div className="scroll">
              <table className="catalog">
                <thead><tr>
                  <th className="box-cell"><input type="checkbox" ref={allBox} aria-label="全选本页待审批项" disabled={!bulkIds.length}
                    checked={!!bulkIds.length && bulkIds.length===currentChecks.length}
                    onChange={e=>setChecked(e.target.checked?bulkIds:[])}/></th>
                  <th className="name">商品 / SKU</th><th className="cost-col">新进价</th><th className="old-price">当前售价</th>
                  <th className="gm">毛利率</th><th>调整后售价</th><th className="status-col">状态</th>
                </tr></thead>
                <tbody>{displayed.map((r,i)=>{
                  const id=rowId(r)
                  const cost=r.product?.cost
                  const change=cost?(r.unit / cost - 1)*100:null
                  const chosen=active===r
                  const selectable=bulkIds.includes(id)
                  return <tr key={id} className={chosen?'selected':''} aria-selected={chosen} onClick={()=>go(start+i,true)}>
                    <td className="box-cell" onClick={e=>e.stopPropagation()}><input type="checkbox" disabled={!selectable}
                      checked={currentChecks.includes(id)} aria-label={'选择 '+r.quote.sku}
                      onChange={e=>setChecked(e.target.checked?[...checked,id]:checked.filter(n=>n!==id))}/></td>
                    <td className="name"><button className="item" title={r.product?.title || r.quote.title || r.quote.sku}>
                      <Thumb product={r.product}/>
                      <span><strong>{r.product?.title || r.quote.title || r.quote.sku}</strong><small className="sku">{r.quote.sku}</small></span>
                    </button></td>
                    <td className="cost-col">{showMoney(r.unit)}{change!=null && Math.abs(change)>.001 &&
                      <small className={'trend '+(change>0?'loss':'gain')}>{change>0?<ArrowUp/>:<ArrowDown/>}{percent(Math.abs(change))}</small>}
                    </td>
                    <td className="old-price">{showMoney(r.product?.price)}</td>
                    <td className={'gm '+(r.currentMargin==null?'':r.currentMargin<batch.settings.margin?'loss':'gain')}>{percent(r.currentMargin)}</td>
                    <td className="proposed">{showMoney(r.status==='approved' ? r.decision.approved :
                      r.status==='steady' || r.status==='skipped' ? r.product?.price : r.suggested)}</td>
                    <td className="status-col"><Badge status={r.status}/></td>
                  </tr>
                })}</tbody>
              </table>
            </div>
            {!displayed.length && <div className="empty"><PackageSearch size={32}/><h3>没有符合条件的商品</h3>
              <button className="text-btn" onClick={()=>selectFilter('all','')}>清空筛选条件</button></div>}
            <div className="between pagination">
              <span>{visible.length?'显示 '+(start+1)+'–'+(start+displayed.length)+' 项，共 '+visible.length+' 项':'共 0 项'}</span>
              <div className="inline pager"><button className="icon" disabled={!start} onClick={()=>go(start-perPage)} aria-label="上一页"><ChevronLeft/></button>
                <span>{Math.floor(start/perPage)+1} / {Math.max(1,Math.ceil(visible.length/perPage))}</span>
                <button className="icon" disabled={start+perPage>=visible.length} onClick={()=>go(start+perPage)} aria-label="下一页"><ChevronRight/></button>
              </div>
            </div>
          </section>
          {drawer && active && <button className="scrim" aria-label="返回列表" onClick={()=>setDrawer(false)}/>}
          <aside ref={panel} className={'panel detail-panel '+(drawer && active?'opened':'')}>
            {active ? <Detail key={[rowId(active),active.product?.line,active.status,active.decision.approved,batch.settings.margin,batch.settings.rounding,version].join(':')}
              row={active} batch={batch} length={visible.length} index={index}
              close={()=>setDrawer(false)} move={offset=>go(index+offset)} decide={decide}/>
              : <div className="empty"><PackageSearch size={28}/>选择商品查看调价详情</div>}
          </aside>
        </div>
      </>}
    </main>
    {dialog==='import' && <ImportDialog current={batch} close={close} onLoad={load}/>}
    {dialog==='settings' && <SettingsDialog settings={batch.settings} close={close} save={settings=>{
      setBatch({...batch,settings}); selectFilter('all',''); setPrevious(undefined);close();notify('已更新定价规则')
    }}/>}
    {dialog==='help' && <Guide close={close} reset={()=>load(example())}/>}
    {dialog==='export' && <ExportDialog batch={batch} rows={rows} close={close} notify={s=>{setPrevious(undefined);notify(s)}}/>}
    {dialog==='bulk' && <Modal title={'批准 '+currentChecks.length+' 项建议售价'} onClose={close}>
      <div className="bulk-review">{displayed.filter(r=>currentChecks.includes(rowId(r))).map(r=>
        <div className="between" key={rowId(r)}><span>{r.product?.title}<small> · {r.quote.sku}</small></span>
          <strong>{showMoney(r.product?.price)} → {showMoney(r.suggested)}</strong></div>)}</div>
      <p className="muted file-note">批准后可在“导出结果”中下载更新表。店铺售价由你导入后生效。</p>
      <div className="modal-actions"><button className="btn" onClick={close}>取消</button>
        <button className="btn primary" onClick={approveSelected}><Check size={16}/>确认批准</button></div>
    </Modal>}
    {toast && <div role="status" className="toast"><Check size={16}/>{toast}{previous && <button onClick={undo}>撤销</button>}
      <button onClick={()=>setToast('')} aria-label="关闭提示"><X size={15}/></button></div>}
  </>
}

createRoot(document.getElementById('root')!).render(<App/>)
