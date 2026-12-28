import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {withState,seal,schema,transaction} from './storage.mjs'
const e=process.env
if(e.DATABASE_URL!=='postgres://postgres@127.0.0.1:55489/postgres')throw Error('Test container only')
Object.assign(e,{TEST_GHAR:'1',STATE_KEY:randomBytes(32).toString('hex'),WEBHOOK_SECRET:'test-hook',N8N_SECRET:'test-job'})
const {cloud}=await import('./cloud.mjs')
const {engine}=await import('./server.mjs')
const dir=mkdtempSync(tmpdir()+'/test-')
const db=new DatabaseSync(dir+'/state')
engine(db)
db.exec("INSERT INTO members VALUES('tg:9'); INSERT INTO items(u,label,amount,dt) VALUES('tg:9','Test',0,'2000-01-01 09:00')")
db.close()
await transaction(async c=>{
 await c.query(schema)
 await c.query('INSERT INTO family_state(id,payload,active) VALUES(1,$1,true)',[seal(readFileSync(dir+'/state'))])
})
rmSync(dir,{recursive:true})
let sent=[]
const app=cloud(async (_,payload)=>sent.push(payload.text))
await new Promise(r=>app.listen(0,'127.0.0.1',r))
const post=(path,headers={},body='')=>fetch('http://127.0.0.1:'+app.address().port+path,{method:'POST',headers,body})
const job=()=>post('/jobs',{authorization:'Bearer test-job'})
const update=JSON.stringify({update_id:4,message:{chat:{id:9,type:'private'},from:{id:9},text:'/note test'}})
assert.equal((await post('/jobs')).status,403)
assert.equal((await post('/telegram')).status,403)
assert.equal((await post('/inbox')).status,404)
for(let i=0;i<2;i++)assert.equal((await post('/telegram',{'x-telegram-bot-api-secret-token':'test-hook'},update)).status,200)
assert.equal((await job()).status,200)
assert.equal(sent.length,2)
await withState(d=>assert.equal(d.prepare('SELECT count(*) n FROM entries').get().n,1))
await assert.rejects(withState(d=>{d.exec('DELETE FROM entries');throw Error('rollback')}))
await withState(d=>assert.equal(d.prepare('SELECT count(*) n FROM entries').get().n,1))
app.close()
console.log('PASS real PostgreSQL, authenticated webhook and jobs, duplicate update, reminder, reload and rollback')
