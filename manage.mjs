import {seal,unseal,validate,transaction,schema} from './storage.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {api} from './telegram.mjs'
const [cmd,file]=process.argv.slice(2)
const e=process.env
async function main(){
 if(cmd==='keys'){
 writeFileSync(file,['STATE_KEY','WEBHOOK_SECRET','N8N_SECRET'].map(k=>k+'='+randomBytes(32).toString('hex')).join('\n')+'\n',{mode:0o600,flag:'wx'})
 return
 }
 if(cmd==='stage'||cmd==='sync'){
 validate(file)
 const bytes=readFileSync(file),payload=seal(bytes)
 if(!unseal(payload).equals(bytes))throw Error()
 if(cmd==='stage'){writeFileSync(file+'.sealed',payload,{mode:0o600,flag:'wx'});return}
 await transaction(async c=>{
 await c.query(schema)
 const {rows}=await c.query('INSERT INTO family_state(id,payload) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,revision=family_state.revision+1 WHERE NOT family_state.active RETURNING payload',[payload])
 if(!rows.length||!unseal(rows[0].payload).equals(bytes))throw Error()
 })
 console.log('Verified inactive snapshot')
 return
 }
 if(cmd==='export'){
 const bytes=await transaction(async c=>unseal((await c.query('SELECT payload FROM family_state WHERE id=1')).rows[0].payload))
 writeFileSync(file,bytes,{flag:'wx',mode:0o600})
 validate(file);return
 }
 if(cmd==='invite'){
 const {withState}=await import('./storage.mjs')
 const code=randomBytes(16).toString('hex')
 const me=await api('getMe')
 await withState(db=>db.prepare('INSERT INTO invites VALUES(?,?)').run(code,Date.now()+1800000))
 console.log('https://t.me/'+me.username+'?start='+code)
 return
 }
 if(cmd==='activate'||cmd==='check'){
 const origin=new URL(e.PUBLIC_URL)
 if(origin.protocol!=='https:'||!origin.hostname.endsWith('.onrender.com')||origin.username||origin.password||!/^[a-f0-9]{64}$/.test(e.WEBHOOK_SECRET))throw Error()
 const url=origin.origin+'/telegram'
 const ready=await fetch(origin.origin+'/ready',{headers:{authorization:'Bearer '+e.N8N_SECRET,'X-Telegram-Bot-Api-Secret-Token':e.WEBHOOK_SECRET},redirect:'error'})
 if(!ready.ok)throw Error()
 const result=await ready.json()
 const bot=await api('getMe')
 if(result.bot!==bot.id||!result.matches||result.active&&cmd==='check')throw Error()
 if(cmd==='check'){
 if((await api('getWebhookInfo')).url)throw Error()
 console.log('Inactive cloud service and Telegram verified')
 return
 }
 await transaction(async c=>{
 const row=(await c.query('SELECT payload FROM family_state WHERE id=1 FOR UPDATE')).rows[0]
 unseal(row.payload)
 await api('setWebhook',{url,secret_token:e.WEBHOOK_SECRET,drop_pending_updates:false,allowed_updates:['message'],max_connections:1})
 await c.query('UPDATE family_state SET active=true WHERE id=1')
 })
 if((await api('getWebhookInfo')).url!==url)throw Error()
 console.log('Webhook verified')
 return
 }
 if(cmd==='pause'){
 await transaction(c=>c.query('UPDATE family_state SET active=false WHERE id=1'))
 await api('deleteWebhook',{drop_pending_updates:false})
 return
 }
 throw Error()
}
main().catch(()=>{console.error('Operation failed. Check settings, snapshot, active flag and connectivity. No secrets logged.');process.exitCode=1})
