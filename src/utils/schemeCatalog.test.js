import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,changeFilter,query,label,area,date,safe,portal,emptyKind,pageInRange,notice} from './schemeCatalog.js'
test('only supported params and trimmed encoded search',()=>{
 assert.deepEqual(Object.fromEntries(new URLSearchParams(query({...defaults,search:' A&B ',state:'X',governmentLevel:'central',category:'other',sorting:'publishedAt desc',page:2}))),{search:'A&B',state:'X',governmentLevel:'central',category:'other',sort:'publishedAt',order:'desc',page:'2',limit:'12'})
})
test('filter changes reset page and preserve other selections, defaults clear restrictions',()=>{
 assert.deepEqual(changeFilter({...defaults,state:'X',page:3},'search','foo'),{...defaults,state:'X',search:'foo'})
 assert.equal(query(defaults),'page=1&limit=12&sort=name&order=asc')
})
test('uses API labels and qualifies nationwide scope',()=>{
 const options=[{id:'x',label:'Sample'}]
 assert.equal(label(options,'x'),'Sample')
 assert.equal(area({applicableStates:['x']},options),'Sample')
 assert.match(area({governmentLevel:'central',applicableStates:[]},[]),/local conditions/)
 assert.equal(area({},[]),'Area unknown')
})
test('missing and invalid dates remain unknown',()=>{
 for(const x of [null,undefined,'invalid'])assert.equal(date(x),'Unknown')
})
test('links require absolute http(s) and no credentials',()=>{
 for(const x of ['javascript:alert(1)','data:text/html,x','//example.org','/relative','https:///example.org','https://user@example.org','https://exam ple.org',null])assert.equal(safe(x),null)
 for(const protocol of ['http','https'])assert.equal(safe(protocol+'://example.org'),protocol+'://example.org/')
})
test('publication and website never generate an application action',()=>{
 assert.equal(portal({status:'active',officialWebsite:'https://example.org'}),null)
 assert.equal(portal({applicationUrl:'javascript:x'}),null)
 assert.equal(portal({applicationUrl:'https://example.org/form'}),'https://example.org/form')
 assert.match(notice,/Confirm eligibility and current application availability/)
})
test('page bounds and shrinking results',()=>{
 assert.equal(pageInRange(0,2),1)
 assert.equal(pageInRange(3,1),1)
 assert.equal(pageInRange(2,3),2)
})
test('empty catalog distinct from filtered miss',()=>{
 const f={...defaults,state:'X'}
 assert.equal(emptyKind(0,f),'catalog')
 assert.equal(emptyKind(3,f),'filtered')
})
