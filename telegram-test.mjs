import {setup,poll} from './telegram.mjs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const db=new DatabaseSync(':memory:')
setup(db)
db.exec('CREATE TABLE inbox(id TEXT PRIMARY KEY,u TEXT,data TEXT)')
const code='a'.repeat(32)
db.prepare('INSERT INTO invites VALUES(?,?)').run(code,Date.now()+10000)
const fake=async()=>[1,2,3,4].map(i=>({update_id:i,message:{from:{id:i===4?2:i},chat:{type:i===1?'group':'private',id:i===4?2:i},text:i===4?'/report':'/start '+code}}))
await poll(db,fake)
await poll(db,fake)
assert.deepEqual(db.prepare('select * from inbox').all().map(x=>[x.u,JSON.parse(x.data).text.body]),[['tg:2','help'],['tg:2','report']])
console.log('PASS private pairing, invite reuse, commands and duplicate updates')
