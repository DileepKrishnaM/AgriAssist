export const defaults = { search:'', state:'', category:'', governmentLevel:'', sorting:'name asc', page:1 }
export const changeFilter = (filters,key,value) => ({...filters,[key]:value,page:1})
export function query({sorting,page,search,state,category,governmentLevel}) {
  const [sort,order] = sorting.split(' ')
  return new URLSearchParams(Object.entries({page,limit:12,sort,order,search:search.trim(),state,category,governmentLevel}).filter(([,v])=>v)).toString()
}
export const missing = 'Information not available. Please check the official government website.'
export const notice = 'Confirm eligibility and current application availability with the responsible government department.'
export const label = (options,id) => options.find(o=>o.id===id)?.label || id?.replaceAll('_',' ') || 'Unknown'
export function area(s,states) {
  return s.applicableStates?.length ? s.applicableStates.map(id=>label(states,id)).join(', ')
    : s.governmentLevel==='central' && Array.isArray(s.applicableStates) ? 'Nationwide scope · local conditions may apply' : 'Area unknown'
}
export function safe(value) {
  if(typeof value!=='string'||!/^https?:\/\/[^/?#]/i.test(value)||/[\s\\]/u.test(value)||[...value].some(c=>c.charCodeAt(0)<32)) return null
  try {
    const u=new URL(value)
    return u.hostname.includes('.')&&!u.username&&!u.password ? u.href : null
  } catch { return null }
}
export const portal = s => safe(s.applicationUrl)
export const date = v => v && Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleDateString('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}) : 'Unknown'
export const pageInRange = (page,totalPages)=>Math.max(1,Math.min(page,totalPages))
export const emptyKind = (total,f)=>total && (f.search.trim()||f.category||f.state||f.governmentLevel) ? 'filtered':'catalog'
