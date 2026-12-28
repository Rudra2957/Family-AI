import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import pg from 'pg'

export const schema = `CREATE TABLE IF NOT EXISTS family_state(
 id integer PRIMARY KEY CHECK(id=1), payload bytea NOT NULL,
 active boolean NOT NULL DEFAULT false, revision bigint NOT NULL DEFAULT 1)`
export function seal(bytes){
 const key=Buffer.from(process.env.STATE_KEY||'','hex')
 const iv=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',key,iv)
 return Buffer.concat([iv,cipher.update(gzipSync(bytes)),cipher.final(),cipher.getAuthTag()])
}
export function unseal(payload){
 const key=Buffer.from(process.env.STATE_KEY||'','hex')
 const decipher=createDecipheriv('aes-256-gcm',key,payload.subarray(0,12))
 decipher.setAuthTag(payload.subarray(-16))
 return gunzipSync(Buffer.concat([decipher.update(payload.subarray(12,-16)),decipher.final()]))
}
export function validate(path){
 const db=new DatabaseSync(path,{readOnly:true})
 try{
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Integrity failure')
 for(const t of ['members','items','entries','schedules','draft','history','inbox','invites','cursor_tg'])
 db.prepare('SELECT count(*) FROM '+t).get()
 }finally{db.close()}
}
export async function transaction(fn){
 const url=new URL(process.env.DATABASE_URL)
 const local=['127.0.0.1','localhost'].includes(url.hostname)
 if(!local&&!url.hostname.endsWith('.neon.tech'))throw Error('Unexpected database host')
 url.search=''
 const client=new pg.Client({connectionString:url.href,ssl:local?false:{rejectUnauthorized:true},connectionTimeoutMillis:10000})
 client.on('error',()=>console.error('Database connection closed'))
 await client.connect()
 try{
 await client.query('BEGIN')
 await client.query("SET LOCAL lock_timeout='15s'")
 const result=await fn(client)
 await client.query('COMMIT')
 return result
 }catch(err){await client.query('ROLLBACK').catch(()=>{});throw err}
 finally{await client.end()}
}
// Serialize all writers across restarts and overlapping deployments.
// Only the encrypted, committed Postgres row is authoritative.
export async function withState(fn){
 return transaction(async c=>{
 const {rows:[row]}=await c.query('SELECT payload,active FROM family_state WHERE id=1 FOR UPDATE')
 if(!row?.active)throw Error('Inactive')
 const before=unseal(row.payload)
 const dir=mkdtempSync(join(tmpdir(),'family-'))
 try{
 const file=join(dir,'state.sqlite')
 writeFileSync(file,before,{mode:0o600})
 const db=new DatabaseSync(file)
 let result
 try{
 db.exec('PRAGMA journal_mode=DELETE')
 result=await fn(db)
 }finally{db.close()}
 const after=readFileSync(file)
 if(!after.equals(before))await c.query('UPDATE family_state SET payload=$1,revision=revision+1 WHERE id=1',[seal(after)])
 return result
 }finally{rmSync(dir,{recursive:true,force:true})}
 })
}
