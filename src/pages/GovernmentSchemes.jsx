import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import axios from 'axios'
import {Link} from 'react-router-dom'
import {API_BASE_URL} from '../config/api'
import {addAuthenticationChangeListener,notifyAuthenticationChanged} from '../context/notificationAuth'
import {defaults,changeFilter,query,missing,notice,label,area,safe,portal,date,pageInRange,emptyKind} from '../utils/schemeCatalog'
import './GovernmentSchemes.css'

const tokenNow=()=>localStorage.getItem('token')
const icons={income_support:'₹',crop_insurance:'🛡',agricultural_credit:'🏦',subsidy:'🌱',irrigation:'💧',equipment_machinery:'🚜',soil_health:'🌿',renewable_energy:'☀',training_development:'📖',other:'🏛'}
const levels=[{id:'central',label:'Central'},{id:'state',label:'State'}]
const sorts=[['name asc','Name A–Z'],['name desc','Name Z–A'],['publishedAt desc','Recently published'],['updatedAt desc','Recently updated'],['applicationDeadline asc','Deadline (unknown first)']].map(([id,label])=>({id,label}))

function useResource(path,delay=0) {
  const token=useSyncExternalStore(addAuthenticationChangeListener,tokenNow)
  const [attempt,setAttempt]=useState(0)
  const [result,setResult]=useState(null)
  useEffect(()=>{
    const controller=new AbortController()
    const current=()=>!controller.signal.aborted && tokenNow()===token
    const timer=setTimeout(async()=>{
      if(!token||!current()) return
      const get=async suffix=>{
        const {data}=await axios.get(API_BASE_URL+'/schemes'+suffix,{
          signal:controller.signal, timeout:15000, withCredentials:false, headers:{Authorization:'Bearer '+token}
        })
        if(!data?.success) throw Error()
        return data
      }
      setResult(null)
      try {
        let data
        if(path==='metadata'){
          const [{summary},{categories},{states}]=await Promise.all(['/summary','/categories','/states'].map(get))
          if(!summary?.byGovernmentLevel||!Number.isInteger(summary.total)||!Array.isArray(categories)||!Array.isArray(states)) throw Error()
          data={summary,categories,states}
        } else {
          data=await get(path)
          if(path.startsWith('?') ? !Array.isArray(data.schemes)||!data.pagination?.totalPages : !data.scheme) throw Error()
        }
        if(current()) setResult({path,attempt,token,data})
      } catch(e){
        if(!current()) return
        const error=e.response?.status||500
        if(error===401){localStorage.removeItem('token');notifyAuthenticationChanged()}
        else setResult({path,attempt,token,error})
      }
    },delay)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[path,delay,token,attempt])
  const valid=result?.path===path&&result.attempt===attempt&&result.token===token
  return {...(valid?result:{}),retry:()=>setAttempt(n=>n+1)}
}

function Feedback({resource,subject}){
  return resource.error ? <div role="alert"><p>{resource.error===404&&subject==='scheme details'?'This scheme is no longer available.':resource.error===400?'Check your filters and use a letter or number in your search.':'Unable to load '+subject+'. Please try again.'}</p><button onClick={resource.retry}>Retry</button></div>:<p role="status">Loading {subject}…</p>
}
function External({url,children}){
  const href=safe(url)
  return href?<a href={href} target="_blank" rel="noopener noreferrer" aria-label={children+' (opens in a new tab)'}>{children} ↗</a>:null
}
function Classification({s,meta}){
  return <><small><span aria-hidden="true">{icons[s.category]} </span>{label(meta.categories,s.category)} · {label(levels,s.governmentLevel)}</small><p>{area(s,meta.states)}</p></>
}
function Details({id,meta,close}){
  const ref=useRef(null)
  const resource=useResource('/'+encodeURIComponent(id))
  const s=resource.data?.scheme
  const sources=s?.sourceUrls?.filter(safe)||[]
  useEffect(()=>{
    const dialog=ref.current
    const opener=document.activeElement
    dialog.showModal()
    return ()=>{dialog.close();opener?.focus()}
  },[])
  return <dialog ref={ref} aria-labelledby="gs-title" onCancel={e=>{e.preventDefault();close(resource.error===404)}}>
    <button onClick={()=>close(resource.error===404)}>Close details</button>
    <h2 id="gs-title">{s?.name||'Scheme details'}</h2>
    {!s?<Feedback resource={resource} subject="scheme details"/>:<>
      {s.shortName&&<strong>{s.shortName}</strong>}
      <Classification s={s} meta={meta}/>
      <aside>{notice}</aside>
      {[['Overview',s.description],['Department',s.department],['Benefits',s.benefits],['Eligibility criteria',s.eligibility],['Required documents',s.requiredDocuments],['Application process',s.applicationProcess],['Helpline',s.helpline]].map(([title,value])=><section key={title}><h3>{title}</h3>{Array.isArray(value)&&value.length?<ul>{value.map((v,i)=><li key={i}>{v}</li>)}</ul>:<p>{value?.length?value:missing}</p>}</section>)}
      {Object.entries(s.eligibilityRules||{}).filter(([,v])=>v!=null&&(!Array.isArray(v)||v.length)).map(([key,v])=><p key={key}><b>{({applicableStates:'States in eligibility criteria',applicableCrops:'Crops',minLandholdingHectares:'Minimum area (ha)',maxLandholdingHectares:'Maximum area (ha)',farmerCategories:'Farmer categories',landOwnership:'Land ownership'})[key]}</b> · {Array.isArray(v)?v.map(x=>key==='applicableStates'?label(meta.states,x):x).join(', '):String(v).replaceAll('_',' ')}</p>)}
      <h3>Application dates</h3><p>Start · {date(s.applicationStartDate)}<br/>Deadline · {date(s.applicationDeadline)}</p>
      <h3>Official website</h3>{safe(s.officialWebsite)?<External url={s.officialWebsite}>Official website</External>:missing}
      <h3>Application portal</h3>{portal(s)?<External url={portal(s)}>Official application portal</External>:missing}
      <h3>Information sources</h3>{sources.length?sources.map((v,i)=><p key={i}><External url={v}>{'Source '+(i+1)+' · '+new URL(v).hostname}</External></p>):missing}
      <p>Last verified · {date(s.lastVerifiedAt)}</p>
    </>}
  </dialog>
}

function Catalog({meta,refresh}){
  const [filters,set]=useState(defaults)
  const [id,select]=useState(null)
  const list=useResource('?'+query(filters),filters.search?300:0)
  const {schemes,pagination:p}=list.data||{}
  const change=k=>e=>set(changeFilter(filters,k,e.target.value))
  const page=n=>set({...filters,page:pageInRange(n,p.totalPages)})
  const clear=()=>set(defaults)
  const {total,byGovernmentLevel}=meta.summary
  return <>
    <dl>{[['Published schemes',total],['Central schemes',byGovernmentLevel.central],['State schemes',byGovernmentLevel.state]].map(([t,n])=><div key={t}><dt>{t}</dt><dd>{n??'—'}</dd></div>)}</dl>
    <section className="gs-panel"><h2>Find farm support</h2>
      <label>Search schemes<input type="search" maxLength={120} placeholder="Search by name or keyword" value={filters.search} onChange={change('search')}/></label>
      <div className="gs-fields">{[['state','State or union territory',meta.states,'All states and territories'],['category','Category',meta.categories,'All categories'],['governmentLevel','Government level',levels,'All levels'],['sorting','Sort by',sorts]].map(([key,t,opts,all])=><label key={key}>{t}<select value={filters[key]} onChange={change(key)}>{all&&<option value="">{all}</option>}{opts.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label>)}</div>
      <button onClick={clear}>Clear filters</button>
    </section>
    <h2>Scheme directory</h2>
    {!p?<Feedback resource={list} subject="scheme directory"/>:filters.page>p.totalPages?<section className="gs-panel"><p>This page is no longer available.</p><button onClick={()=>page(1)}>Return to first page</button></section>:!schemes.length?<section className="gs-panel gs-empty" role="status"><span aria-hidden="true">🌱</span>{emptyKind(total,filters)==='catalog'?<><h3>No government schemes are currently available.</h3><p>Verified schemes will appear once published.</p></>:<><h3>No schemes match your filters.</h3><button onClick={clear}>Clear filters</button></>}</section>:<>
      <p role="status">{p.total} matching schemes</p><div className="gs-grid">{schemes.map(s=><article key={s._id} className="gs-panel">
        <Classification s={s} meta={meta}/><h3>{s.name}</h3>{s.shortName&&<strong>{s.shortName}</strong>}
        <p>{s.shortDescription||s.description||missing}</p>{s.lastVerifiedAt&&<p>Last verified · {date(s.lastVerifiedAt)}</p>}
        <footer><button aria-label={'View details for '+s.name} onClick={e=>{e.currentTarget.focus();select(s._id)}}>View details</button><External url={s.officialWebsite}>Official website</External></footer>
      </article>)}</div>
      <nav aria-label="Scheme pages"><button disabled={p.page<=1} onClick={()=>page(p.page-1)}>Previous</button> Page {p.page} of {p.totalPages} <button disabled={p.page>=p.totalPages} onClick={()=>page(p.page+1)}>Next</button></nav>
    </>}
    {id&&<Details id={id} meta={meta} close={gone=>{select(null);if(gone)refresh()}}/>}
  </>
}
export default function GovernmentSchemes(){
  const meta=useResource('metadata')
  return <main className="gs-page"><Link to="/dashboard">← Dashboard</Link>
    <header><small>AGRIASSIST / FARM SUPPORT</small><h1>Government Schemes</h1><p>Explore central and state programmes for your farm.<br/>{notice}</p></header>
    {meta.data?<Catalog meta={meta.data} refresh={meta.retry}/>:<Feedback resource={meta} subject="directory overview and filters"/>}
  </main>
}
