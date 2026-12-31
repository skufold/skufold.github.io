import { useState, type CSSProperties } from 'react'
import {
  ArrowRight, ArrowUpRight, ArrowUp, Check, CheckCircle2, ChevronDown,
  CirclePlay, ClipboardCheck, Copy, Download, FileCheck2, FileSpreadsheet, FileUp, Layers3, LockKeyhole,
  Mail, Menu, MessagesSquare, RefreshCw, ShieldCheck, SlidersHorizontal, Store, X,
} from 'lucide-react'
import { defaults, review, targetPrice } from './pricing.ts'
import { example } from './demo.ts'
import { Badge, money, Thumb } from './common.tsx'
import { TemplateButton } from './Import.tsx'
import './home.css'

const contact = 'weibiaoou@foxmail.com'
const feedback = 'mailto:' + contact + '?subject=' + encodeURIComponent('SkuFold 使用反馈与咨询')
const demo = example()
const rows = review(demo)
const nav = [
  ['workflow','使用流程'],['features','产品功能'],['faq','常见问题'],['contact','联系与反馈'],
]
const steps = [
  { title:'导入表格', icon:FileUp, headline:'从店铺和供应商的两张表开始',
    body:'选择店铺商品表和供应商价表，SkuFold 会识别中英文列名，按 SKU 匹配商品。你可以检查列对应关系，再设定目标毛利率。' },
  { title:'复核售价', icon:SlidersHorizontal, headline:'先看毛利缺口，再处理例外',
    body:'按新进价推算每件商品的毛利。包装数量变化、临时促销和货号冲突会单独标出，核实后才能批准。已达标的商品默认保留原价。' },
  { title:'审批导出', icon:ClipboardCheck, headline:'只把你批准的售价写进更新表',
    body:'逐项修改或批量批准建议价。下载完整复核明细给团队确认，也可以生成 Matrixify 更新表，由你导入店铺。' },
  { title:'价格回查', icon:RefreshCw, headline:'再核对一次，确定哪些价格已生效',
    body:'用最新店铺导出表比对已批准的价格，按变体 ID 定位漏改、重复和价格不符的记录，下载差异清单跟进。' },
]
const questions = [
  ['使用 SkuFold 需要付费或注册吗？','现在所有自助功能免费开放。打开示例就能体验完整流程，准备好自己的表格后即可开始复核。'],
  ['我需要准备哪些文件？','店铺表至少包含 SKU 和当前售价，供应商表至少包含 SKU 和报价。支持 XLSX、CSV 和 TSV，单文件最大 12 MB，每张表最多 10,000 行。要生成 Matrixify 更新表，请保留商品 ID 和变体 ID，并将这两列设为文本。'],
  ['售价是怎么算出来的？','先用供应商报价除以每包件数，得到单件进价。建议售价等于单件进价 ÷（1 − 目标毛利率）。例如进价 104.50 元、目标毛利率 45%，建议售价为 190 元。批次内请使用相同币种和税费口径。'],
  ['没有安装 Matrixify 也能用吗？','可以。SKU 匹配、毛利试算、异常核实和复核明细导出都能独立使用。使用 Matrixify 更新价格时，建议先备份店铺数据，并用少量商品试导。'],
  ['SkuFold 会直接修改店铺吗？','变更由你手动导入店铺后生效。SkuFold 生成的 Matrixify 文件只包含已批准商品的 ID、变体 ID、更新指令和新售价。'],
  ['谁能看到我的商品表和进价？','导入的表格只在当前浏览器内存中解析，文件内容不会发送到服务器。关闭或刷新页面会清除本次数据，请提前下载复核结果。'],
]
type HomeProps = {
  resume: boolean
  start: () => void
  viewDemo: (margin:number, line?:number, step?:number) => void
  openWorkspace: () => void
}
export function Wordmark() {
  return <a className="brand" href="#home" aria-label="SkuFold 首页"><img src="./brand.png" alt="" width="35" height="35"/>SkuFold</a>
}
export function FeedbackLink() {
  return <a className="feedback-link" href={feedback}><MessagesSquare size={16}/>联系与反馈</a>
}

function Studio({ margin, onMargin }: {margin:number; onMargin:(value:number)=>void}) {
  const lamp=rows[0]
  const price=targetPrice(lamp.quote,{...defaults,margin})
  return <div className="studio">
    <img className="studio-art" width="1710" height="1410" src="./studio.webp" fetchPriority="high"
      alt="暮光蘑菇台灯、陶瓷杯和花瓶摆在贴有商品条码的包装盒上"/>
    <div className="cost-float">
      <span className="cost-mark"><ArrowUpRight size={21}/></span>
      <div><small>台灯新进价</small><div className="cost-value">¥104.50 <em><ArrowUp size={12}/>17.4%</em></div></div>
    </div>
    <div className="price-float">
      <div className="float-output">
        <span>{price < lamp.product!.price ? '目标价下限' : '建议售价'}</span>
        <output htmlFor="margin-try" aria-live="polite">{money(price,'CNY')}</output>
      </div>
      <div className="float-input">
        <label htmlFor="margin-try">目标毛利率</label><b>{margin}%</b>
      </div>
      <input type="range" id="margin-try" min="15" max="75" step="1" value={margin}
        aria-valuetext={margin+'%'} style={{'--pct':(margin-15)/60*100+'%'} as CSSProperties}
        onChange={e=>onMargin(e.currentTarget.valueAsNumber)}/>
    </div>
  </div>
}

function FlowPreview({step}:{step:number}) {
  const previewRows=[rows[0],rows[2],rows[3]]
  return <div className="tour-visual">
    <div className="mini-app" key={step}>
      <div className="mini-title"><img src="./brand.png" alt="" width="24" height="24"/>SkuFold<span>/</span>{steps[step].title}
        <small>示例</small></div>
      {step===0 && <div className="mini-content">
        <div className="mini-files">
          {['店铺商品.xlsx','供应商报价.csv'].map((name,i)=><div key={name}>
            <span className={'mini-file-icon color-'+i}><FileSpreadsheet size={23}/></span>
            <div><b>{name}</b><small>12 条商品记录</small></div>
            <CircleDone/>
          </div>)}
        </div>
        <div className="mini-match"><span><Layers3 size={16}/>按 SKU 匹配</span><b>11 条匹配 · 1 条待匹配</b></div>
      </div>}
      {step===1 && <div className="mini-content mini-items">
        {previewRows.map(r=><div key={r.quote.line}>
          <Thumb product={r.product}/><div><b>{r.product?.title}</b><small>{r.quote.sku}</small></div>
          <strong>{money(r.suggested,'CNY')}</strong><Badge status={r.status}/>
        </div>)}
      </div>}
      {step===2 && <div className="mini-content">
        <div className="mini-files">
          <div><span className="mini-file-icon color-1"><ClipboardCheck size={22}/></span><div><b>调价复核明细.xlsx</b><small>全部 12 项 · 含异常清单</small></div><Download size={17}/></div>
          <div><span className="mini-file-icon color-0"><FileCheck2 size={22}/></span><div><b>Matrixify 更新表.xlsx</b><small>仅 2 项已批准售价</small></div><Download size={17}/></div>
        </div>
        <div className="mini-match"><span><ShieldCheck size={16}/>仅更新价格字段</span><b>保留标题和库存</b></div>
      </div>}
      {step===3 && <div className="mini-content mini-check">
        <h3>核对 2 项 · 1 项异常</h3>
        <div><span>商品 SKU</span><span>批准价</span><span>实际价</span><span>结果</span></div>
        <div><b>TB-1086</b><span>¥450</span><span>¥450</span><span className="gain">一致</span></div>
        <div><b>MG-5013</b><span>¥88</span><span>¥79</span><span className="loss">价格不符</span></div>
      </div>}
    </div>
  </div>
}

function CircleDone() {
  return <CheckCircle2 size={18} color="#159173" aria-label="已识别"/>
}

function ProductTour({viewDemo}:Pick<HomeProps,'viewDemo'>) {
  const [step,setStep]=useState(0)
  return <section className="site-section tour" id="workflow">
    <div className="home-wrap">
      <div className="section-title">
        <h2>从收到报价，到确认改价</h2>
        <p>四步处理一批商品，随时回到原始记录核对。</p>
      </div>
      <div className="tour-tabs" aria-label="查看使用流程">
        {steps.map(({title,icon:Icon},i)=><button key={title} aria-pressed={i===step} onClick={()=>setStep(i)}>
          <Icon size={18}/>{title}
        </button>)}
      </div>
      <div className="tour-main">
        <div className="tour-copy">
          <h3>{steps[step].headline}</h3><p>{steps[step].body}</p>
          {step===0 ? <TemplateButton/> :
            <button className="text-btn" onClick={()=>viewDemo(45,step===1?4:2,step)}>
              {['','试着核实包装','体验导出','体验价格回查'][step]}<ArrowRight size={17}/>
            </button>}
        </div>
        <FlowPreview step={step}/>
      </div>
    </div>
  </section>
}

const examples = [
  { idx:0, wideImage:'lamp', name:'进价上涨', lead:'找到毛利不足的商品', details:'新进价让台灯的毛利率降到 38.2%。将售价从 169 元调到 190 元，就能达到 45% 的目标。' },
  { idx:2, wideImage:'vases', name:'包装变化', lead:'把整包报价换算成单件', details:'花瓶改成 4 件一包，整包报价 324 元。按 81 元单价复核，避免把整包价当作单件成本。' },
  { idx:6, wideImage:'chair', name:'临时促销', lead:'区分促销价与日常进价', details:'供应商暂时给沙发打折。先核实这笔报价，再决定是否要调整店铺的长期售价。' },
]
function Scenarios({viewDemo}:Pick<HomeProps,'viewDemo'>) {
  return <section className="site-section scenarios" id="features">
    <div className="home-wrap">
      <div className="section-title"><h2>这些调价细节，值得多看一眼</h2>
        <p>选一件示例商品，看看它为什么需要复核。</p></div>
      <div className="scenarios-grid">
        {examples.map(({idx,name,lead,details,wideImage},i)=>{
          const row=rows[idx]
          return <button className={'scenario scenario-'+i} key={idx} onClick={()=>viewDemo(45,row.quote.line)}>
            <div className="scenario-art">
              <picture>
                <source media="(max-width: 860px)" srcSet={'./products/'+row.product!.image+'.webp'}/>
                <img className="thumb" width="850" height="440" src={'./case-'+wideImage+'.webp'} alt="" loading="lazy"/>
              </picture>
              <span>{name}</span>
            </div>
            <div className="scenario-content"><h3>{lead}<ArrowUpRight size={19}/></h3><p>{details}</p></div>
          </button>
        })}
      </div>
    </div>
  </section>
}

export function Home({start,viewDemo,resume,openWorkspace}:HomeProps) {
  const [margin,setMargin]=useState(45)
  const [menu,setMenu]=useState(false)
  const [copied,setCopied]=useState(false)
  const [copyFailed,setCopyFailed]=useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(contact)
      setCopied(true)
      window.setTimeout(()=>setCopied(false),2600)
    } catch {setCopyFailed(true)}
  }
  return <div className="home-page" id="home" onKeyDown={e=>{if(e.key==='Escape')setMenu(false)}}>
    <header className="marketing-bar">
      <div className="home-wrap marketing-nav">
        <Wordmark/>
        <nav className={menu?'show-nav':''} aria-label="网站导航" onClick={()=>setMenu(false)} id="navigation">
          {nav.map(([id,title])=><a key={id} href={'#'+id}>{title}</a>)}
        </nav>
        <div className="head-actions">
          <button className="site-action compact" onClick={openWorkspace}>{resume?'继续复核':'进入工作台'}<ArrowUpRight size={17}/></button>
          <button className="menu-toggle" aria-expanded={menu} aria-controls="navigation" onClick={()=>setMenu(!menu)}
            aria-label={menu?'关闭导航':'打开导航'}>{menu?<X/>:<Menu/>}</button>
        </div>
      </div>
    </header>
    <main onClick={()=>setMenu(false)}>
      <section className="hero-band">
        <div className="home-wrap hero">
          <div className="hero-copy">
            <div className="eyebrow"><Store size={17}/>Shopify 店铺调价助手</div>
            <h1>进价变了，<br/><span>售价怎么调？</span></h1>
            <p>导入商品表和供应商报价，按目标毛利率计算建议售价。核实异常后，导出调价清单。</p>
            <div className="home-actions">
              <button className="site-action" onClick={start}>免费开始调价<ArrowRight size={19}/></button>
              <button className="site-action secondary" onClick={()=>viewDemo(margin)}><CirclePlay size={20}/>体验示例</button>
            </div>
            <div className="hero-notes"><span><Check size={16}/>无需注册</span><span><LockKeyhole size={15}/>表格仅在本机处理</span></div>
          </div>
          <Studio margin={margin} onMargin={setMargin}/>
        </div>
      </section>
      <ProductTour viewDemo={viewDemo}/>
      <Scenarios viewDemo={viewDemo}/>
      <section className="site-section qna" id="faq">
        <div className="home-wrap faq-layout">
          <div><h2>常见问题</h2><p>想先看看需要哪些数据？</p><TemplateButton/></div>
          <div className="questions">{questions.map(([question,answer])=><details key={question}>
            <summary>{question}<ChevronDown size={19}/></summary><p>{answer}</p>
          </details>)}</div>
        </div>
      </section>
      <section className="home-wrap contact-strip" id="contact">
        <div>
          <h2>拿一份报价，试着调一次价</h2>
          <p>免费使用，支持 Excel、CSV 和 TSV。</p>
        </div>
        <button className="site-action light" onClick={start}>开始复核<ArrowRight size={18}/></button>
      </section>
    </main>
    <footer className="home-wrap home-footer">
      <div className="footer-brand"><Wordmark/><p>为 Shopify 店主和运营团队设计的调价复核工具。</p></div>
      <div className="footer-links"><strong>快速入口</strong><button onClick={()=>viewDemo(margin)}>体验示例</button><a href="#verify">价格回查</a><a href="#faq">常见问题</a></div>
      <div className="contact-info">
        <strong>联系与反馈</strong>
        <div className="email-line"><a href={feedback}><Mail size={16}/>{contact}</a>
          <button onClick={copy} aria-label="复制联系邮箱">{copied?<Check size={16}/>:<Copy size={16}/>}</button>
        </div>
        <small aria-live="polite">{copied?'邮箱地址已复制':copyFailed?'请选中邮箱地址手动复制。':'欢迎反馈使用体验，邮件中请隐去商业数据。'}</small>
      </div>
      <div className="subfooter"><span>© {new Date().getFullYear()} SkuFold 价序</span>
        <a href="https://github.com/skufold/skufold.github.io" target="_blank" rel="noopener noreferrer">GitHub <ArrowUpRight size={14}/></a></div>
    </footer>
  </div>
}
