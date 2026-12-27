import assert from 'node:assert/strict'
Object.assign(process.env,{TEST_GHAR:'1',DB:':memory:',PHONE_ID:'100',FAMILY_IDS:'11111111,22222222',APP_SECRET:'secret'})
const {answer,ingest,server}=await import('./server.mjs')
const ask=(u,body,items)=>answer(u,{type:'text',text:{body}},()=>({items}))
assert.match(await ask('a','food',[{label:'food',rupees:42.5}]),/YES/)
assert.match(await ask('a','report'),/₹0.00/)
assert.match(await ask('b','yes'),/No pending/)
await ask('a','yes')
await ask('a','yes')
assert.match(await ask('a','report'),/₹42.50/)
assert.match(await ask('b','report'),/₹0.00/)
await ask('b','appointment',[{label:'doctor',when:'2099-01-01 10:00'}])
await ask('b','yes')
assert.match(await ask('b','list'),/doctor/)
assert.doesNotMatch(await ask('a','list'),/doctor/)
assert.match(await ask('a','past',[{label:'bad',when:'2000-01-01 10:00'}]),/future/)
const event={entry:[{changes:[{value:{metadata:{phone_number_id:'100'},messages:[{id:'1',from:'11111111',type:'text',text:{body:'help'}},{id:'2',from:'99999999'}]}}]}]}
ingest(event);ingest(event)
const internal=server(true).listen(0,'127.0.0.1')
const external=server(false).listen(0,'127.0.0.1')
await new Promise(resolve=>internal.once('listening',resolve))
const post=(s,p)=>fetch('http://127.0.0.1:'+s.address().port+p,{method:'POST'})
try{
assert.equal((await post(external,'/whatsapp')).status,403)
assert.equal((await post(external,'/due')).status,404)
const real=fetch
global.fetch=(url,...args)=>url.startsWith('https:')?Response.json({}):real(url,...args)
assert.deepEqual(await (await post(internal,'/inbox')).json(),{processed:1,failed:0})
assert.equal((await (await post(internal,'/inbox')).json()).processed,0)
console.log('PASS • privacy, drafts, totals, dates, webhook access, allowlist and deduplication')
}finally{internal.close();external.close()}
const {createHmac}=await import('node:crypto')
const gateway=server(false).listen(0,'127.0.0.1')
await new Promise(resolve=>gateway.once('listening',resolve))
try{
const url='http://127.0.0.1:'+gateway.address().port+'/twilio'
Object.assign(process.env,{PROVIDER:'twilio',TWILIO_WEBHOOK_URL:url,TWILIO_ACCOUNT_SID:'ACtest',TWILIO_FROM:'+12000000000',TWILIO_AUTH_TOKEN:'fake'})
const body=new URLSearchParams({Body:'help',AccountSid:'ACtest',MessageSid:'SMtest',To:'whatsapp:+12000000000',From:'whatsapp:+11111111'})
const signature=createHmac('sha1','fake').update(url+'AccountSidACtestBodyhelpFromwhatsapp:+11111111MessageSidSMtestTowhatsapp:+12000000000').digest('base64')
const submit=()=>fetch(url,{method:'POST',body,headers:{'X-Twilio-Signature':signature}})
assert.match(await (await submit()).text(),/Response><Message>Family AI/ )
assert.equal((await submit()).status,200)
body.set('Body','tampered')
assert.equal((await submit()).status,403)
console.log('PASS Twilio signature, TwiML and tamper detection')
}finally{gateway.close()}

assert.equal(await answer('a',{type:'text',text:{body:'Hello'}},async()=>({greeting:'Welcome!'})),'Family AI • Gemini\nWelcome!')
console.log('PASS simulated Gemini greeting')
