import {transaction,unseal} from './storage.mjs'
import {readFileSync} from 'node:fs'
transaction(async c=>{
 const row=(await c.query('SELECT * FROM family_state WHERE id=1')).rows[0]
 console.log('Active:',row.active,'Equal to backup:',unseal(row.payload).equals(readFileSync(process.argv[2])))
}).catch(()=>{console.log('Check failed');process.exitCode=1})
