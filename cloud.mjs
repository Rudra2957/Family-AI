import http from 'node:http'
import {timingSafeEqual} from 'node:crypto'
import {withState,transaction,unseal} from './storage.mjs'
import {accept,api} from './telegram.mjs'
const e=process.env
e.FAMILY_CLOUD='1'
e.PROVIDER='telegram'
const {engine}=await import('./server.mjs')
function equal(a,b){
 const left=Buffer.from(a||''),right=Buffer.from(b)
 return left.length===right.length&&timingSafeEqual(left,right)
}
export function cloud(deliver){
 let tail=Promise.resolve()
 function serial(task){
 const result=tail.then(task)
 tail=result.catch(()=>{})
 return result
 }
 async function processJobs(){
 return serial(()=>withState(async db=>{
 const service=engine(db,{webhook:true,deliver})
 const a=await service.run('/inbox')
 const b=await service.run('/due')
 return {processed:a.processed+b.processed,failed:a.failed+b.failed}
 }))
 }
 const app=http.createServer(async(req,res)=>{
 const end=(status,data={})=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 try{
 const path=req.url
 if(req.method==='GET'&&['/','/healthz'].includes(path))return end(200,{ok:true})
 if(path==='/ready'||path==='/jobs'){
 if(!equal(req.headers.authorization,'Bearer '+e.N8N_SECRET))return end(403)
 if(path==='/ready'&&req.method==='GET'){
 const active=await transaction(async c=>{
 const row=(await c.query('SELECT payload,active FROM family_state WHERE id=1')).rows[0]
 unseal(row.payload)
 return row.active
 })
 const bot=await api('getMe')
 return end(200,{active,bot:bot.id,matches:equal(req.headers['x-telegram-bot-api-secret-token'],e.WEBHOOK_SECRET)})
 }
 if(path==='/jobs'&&req.method==='POST'){
 const stats=await processJobs()
 return end(stats.failed?502:200,stats)
 }
 return end(405)
 }
 if(path!=='/telegram'||req.method!=='POST')return end(404)
 if(!equal(req.headers['x-telegram-bot-api-secret-token'],e.WEBHOOK_SECRET))return end(403)
 const chunks=[]
 let size=0
 for await(const part of req){if((size+=part.length)>1048576)return end(413);chunks.push(part)}
 let update
 try{update=JSON.parse(Buffer.concat(chunks).toString())}catch{return end(400)}
 if(!Number.isSafeInteger(update?.update_id))return end(400)
 await serial(()=>withState(db=>accept(db,[update],true)))
 end(200,{ok:true})
 processJobs().catch(()=>console.error('Deferred jobs pending'))
 }catch{end(503,{error:'Retry later'})}
 })
 return app
}
if(!e.TEST_GHAR){
 for(const key of ['TELEGRAM_TOKEN','GEMINI_API_KEY','MODEL','DATABASE_URL','WEBHOOK_SECRET','N8N_SECRET','STATE_KEY']){
 if(!e[key]||(/SECRET|STATE_KEY/.test(key)&&!/^[a-f0-9]{64}$/.test(e[key])))throw Error('Missing or invalid '+key)
 }
 if(e.N8N_SECRET===e.WEBHOOK_SECRET)throw Error('Use independent secrets')
 cloud().listen(Number(e.PORT||10000),'0.0.0.0')
}
