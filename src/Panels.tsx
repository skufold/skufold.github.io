import { useState } from 'react'
import { ArrowRight, Check, Download, FileCheck2, FileSpreadsheet, Info, SearchCheck, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { ErrorNote, message, Modal } from './common.tsx'
import { FilePane, Rules, validMargin } from './Import.tsx'
import { approvedUpdates, reconcile, type Batch, type Row, type Settings } from './pricing.ts'
import { detailTables, download, parseRows, updateTable, type Source } from './sheets.ts'

type Close = { close: () => void }

export function SettingsDialog({settings,save,close}:{settings:Settings;save:(v:Settings)=>void} & Close) {
  const [next,setNext] = useState(settings)
  return <Modal title="定价规则" onClose={close}>
    <p className="muted intro">建议售价 = 单件新进价 ÷（1 − 目标毛利率）</p>
    <Rules settings={next} setSettings={setNext}/>
    {!validMargin(next.margin) && <ErrorNote error="毛利率应为 0 到 95 之间的数字，最多两位小数。"/>}
    <div className="notice neutral"><Info size={17}/>毛利达标的商品默认保留原价。修改规则会重算建议价，已批准的售价仍按你的决定保留。</div>
    <div className="modal-actions"><button className="btn" onClick={close}>取消</button>
      <button className="btn primary" disabled={!validMargin(next.margin)} onClick={()=>save(next)}>应用规则</button>
    </div>
  </Modal>
}

export function ExportDialog({batch,rows,close,notify}:{batch:Batch;rows:Row[];notify:(s:string)=>void} & Close) {
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const approved = rows.filter(r=>r.status==='approved')
  const invalid = approved.filter(r=>r.exportError)
  const [mode,setMode] = useState<'summary'|'update'>('summary')
  async function exportData() {
    setBusy(true)
    try {
      const tables = mode==='summary' ? detailTables(batch, rows) : [updateTable(rows)]
      const day = new Date().toLocaleDateString('sv-SE')
      await download(tables, 'SkuFold-' + (batch.demo?'示例-':'') + (mode==='summary'?'调价复核':'Matrixify') + '-' + day)
      close()
      notify('已生成 ' + (mode==='summary'?'调价复核明细':'Matrixify 更新文件'))
    } catch (err) { setError(message(err)) }
    finally { setBusy(false) }
  }
  return <Modal title="导出结果" onClose={close}>
    <p className="muted intro">当前批次共 {rows.length} 条报价，已批准 {approved.length} 项。导出格式为 Excel 工作簿。</p>
    <button className={'choice '+(mode==='summary'?'chosen':'')} onClick={()=>setMode('summary')} aria-pressed={mode==='summary'}>
      <FileSpreadsheet/><div><b>调价复核明细</b><p>全部 {rows.length} 条记录、异常清单及定价规则，供复核与留档。</p></div><i/>
    </button>
    <button className={'choice '+(mode==='update'?'chosen':'')} disabled={!approved.length || !!invalid.length}
      onClick={()=>setMode('update')} aria-pressed={mode==='update'}>
      <FileCheck2/><div><b>Matrixify 价格更新表</b><p>只包含已批准的 {approved.length} 项售价，按商品与变体 ID 更新。</p></div><i/>
    </button>
    {!approved.length && <p className="muted file-note">批准调价后即可生成 Matrixify 更新表。</p>}
    {!!invalid.length && <ErrorNote error={invalid.length+' 项已批准商品的 ID 缺失或重复，请先核实或撤销这些批准。'}/>}
    {mode==='update' && <div className="notice warn"><Info size={16}/>{batch.demo?'示例中的商品和 ID 为模拟数据，只用于体验回查。':'请先备份原始商品数据并小批量试导。此文件只更新售价，不会修改成本和库存。'}</div>}
    <ErrorNote error={error}/>
    <div className="modal-actions"><button className="btn" onClick={close}>取消</button>
      <button className="btn primary" disabled={busy} onClick={exportData}><Download size={17}/>{busy?'正在生成…':'下载 Excel'}</button>
    </div>
  </Modal>
}

export function Guide({close,reset}:{reset:()=>void} & Close) {
  const [confirm,setConfirm]=useState(false)
  return <Modal title="使用指南" onClose={close}>
    <div className="guide">
      <h3>准备店铺商品表和供应商价表</h3>
      <p>在“导入文件”下载示例模板。同一工作簿可以选两次，分别指定工作表。SKU 保留前导零，匹配时忽略大小写和首尾空格。商品 ID 与 Variant ID 建议用文本格式。</p>
      <h3>确认成本口径，处理异常</h3>
      <p>供应商报价除以每包件数得到单件进价。未填件数时默认为 1。原进价按单件填写。货号冲突、包装变化或临时促销需要手动核实。只比较供应商表中的行。</p>
      <h3>审核售价并导出</h3>
      <p>使用目标毛利率推算建议售价。对已达标商品保留原价，或在详情手动改价。导出复核明细给店主确认，再导出 Matrixify 更新表。请在目标店铺先试导少量记录。</p>
      <h3>回查生效情况</h3>
      <p>在“价格回查”中上传更新表和更新后的店铺导出表，按商品与变体 ID 核对售价。可下载回查结果，追踪缺失、重复和价格差异。</p>
      <div className="notice neutral"><ShieldCheck size={17}/>数据仅在当前页面处理，刷新或关闭前请导出需要保留的文件。</div>
    </div>
    {confirm && <ErrorNote error="重新载入示例会替换当前批次及回查记录。"/>}
    <div className="modal-actions">
      <button className="btn" onClick={()=>confirm ? reset():setConfirm(true)}>{confirm?'确认替换':'重新载入示例'}</button>
      <button className="btn primary" onClick={close}>知道了</button>
    </div>
  </Modal>
}

type CheckRow = ReturnType<typeof reconcile>[number]

export function CheckPage({rows,demo}:{rows:Row[];demo:boolean}) {
  const [plan,setPlan]=useState<Source>()
  const [actual,setActual]=useState<Source>()
  const [current,setCurrent]=useState(false)
  const [error,setError]=useState('')
  const [results,setResults]=useState<CheckRow[]>([])
  const [all,setAll]=useState(false)
  const [limit,setLimit]=useState(100)
  const approved = rows.filter(r=>r.status==='approved')
  const issues=results.filter(r=>r.result!=='一致')
  const visible=all ? results : issues
  function reset() { setResults([]); setError(''); setLimit(100) }
  function compare() {
    if (!actual || (!current && !plan)) return
    try {
      const expected = current ? approvedUpdates(rows) : parseRows(plan!, 'check')
      const checked = reconcile(expected,parseRows(actual,'check'))
      setResults(checked)
      setAll(checked.every(r=>r.result==='一致'))
      setLimit(100)
      setError('')
    } catch(err) { setError(message(err)) }
  }
  async function exportResults() {
    try {
      await download([{name:'回查结果',headers:['SKU','商品 ID','变体 ID','批准售价','实际售价','核对结果'],
        rows:results.map(r=>[r.sku,r.id,r.variant,r.price,r.actual,r.result])}],'SkuFold-价格回查')
    } catch(err) {setError(message(err))}
  }
  return <div className="check-page">
    <div className="heading"><div><h1>价格回查</h1><p>将计划调价与店铺最新导出表逐项核对，找出未生效的售价。</p></div></div>
    <section className="panel compare-upload">
      <div className="files">
        <div>
          {current ? <div className="selected-source"><FileSpreadsheet/><div><b>当前批次 · 已批准 {approved.length} 项</b>
            <p className="muted">{demo?'使用示例数据':'使用本次复核的最终售价'}</p></div></div> :
            <FilePane kind="check" label="计划更新表" hint="使用 SkuFold 导出的 Matrixify 价格更新表。" source={plan}
              onChange={s=>{reset();setPlan(s)}}/>}
          <label className="checkbox-label current"><input type="checkbox" checked={current} disabled={!approved.length}
            onChange={e=>{reset();setCurrent(e.target.checked)}}/>使用当前批次已批准的 {approved.length} 项{demo?'（示例）':''}</label>
        </div>
        <FilePane kind="check" label="更新后的店铺商品表" hint="需要商品 ID、变体 ID 和最新售价三列。" source={actual}
          onChange={s=>{reset();setActual(s)}}/>
      </div>
      <ErrorNote error={error}/>
      <div className="between check-controls"><span className="inline muted"><ShieldCheck size={16}/>仅核对计划中的变体，确保两份表使用同一币种。</span>
        <button className="btn primary" disabled={!actual || !(current ? approved.length : plan)} onClick={compare}><SearchCheck size={17}/>开始回查</button>
      </div>
    </section>
    {results.length>0 && <section className="panel recheck">
      <div className="between"><h2>核对 {results.length} 项 · {issues.length} 项异常</h2>
        <div className="inline"><button className="btn" onClick={()=>{setAll(!all);setLimit(100)}}><SlidersHorizontal size={15}/>{all?'只看异常':'显示全部'}</button>
        <button className="btn" onClick={exportResults}><Download size={15}/>下载结果</button></div></div>
      <div className="scroll"><table><thead><tr>{['商品 SKU','变体 ID','批准售价','实际售价','核对结果'].map(t=><th key={t}>{t}</th>)}</tr></thead>
        <tbody>{visible.slice(0,limit).map((r,i)=><tr key={i}>
          <td>{r.sku || '—'}</td><td>{r.variant}</td><td>{r.price.toFixed(2)}</td><td>{r.actual?.toFixed(2) ?? '—'}</td>
          <td><span className={'badge '+(r.result==='一致'?'approved':'check')}>{r.result}</span></td>
        </tr>)}</tbody>
      </table></div>
      {!visible.length && <div className="empty"><Check/>全部售价均已核对一致</div>}
      {visible.length>limit && <button className="text-btn more" onClick={()=>setLimit(limit+100)}>显示更多<ArrowRight size={14}/></button>}
    </section>}
  </div>
}
