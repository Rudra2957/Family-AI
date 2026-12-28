import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
Object.assign(process.env,{FAMILY_CLOUD:'1',TEST_GHAR:'1',PROVIDER:'telegram'})
const {engine}=await import('./server.mjs')
const db=new DatabaseSync(':memory:')
const messages=[]
const worker=engine(db,{webhook:true,deliver:async (method,p)=>{
 assert.equal(method,'sendMessage')
 assert.equal(p.chat_id,'1')
 messages.push(p.text)
}})
Date.now=()=>Date.parse('2026-12-27T12:35:00Z')
global.fetch=async url=>{
 if(url.startsWith('https://feeds.bbci.co.uk/'))return new Response('<item><title>Test headline</title><link>https://example.org</link></item>')
 if(url.startsWith('https://geocoding-api.open-meteo.com/'))return Response.json({results:[{name:'Delhi',country:'India',latitude:28,longitude:77}]})
 if(url.startsWith('https://api.open-meteo.com/'))return Response.json({current:{temperature_2m:20},daily:{temperature_2m_min:[16],temperature_2m_max:[25],precipitation_probability_max:[0]}})
 throw Error('Unexpected network request')
}
db.exec(`INSERT INTO members VALUES('tg:1');
 INSERT INTO items(u,label,amount,dt,repeat_rule) VALUES
 ('tg:1','Test reminder',0,'2026-12-27 17:30','daily'),
 ('tg:1','Milk',6000,'2026-12-25 12:00',NULL),
 ('tg:2','Other',4200,'2026-12-25 12:00',NULL);
 INSERT INTO schedules VALUES('tg:1','/weekly','2026-12-27 18:00',''),('tg:1','/morning','2026-12-27 08:00','Delhi');`)
for(let i=0;i<2;i++)assert.equal((await worker.run('/due')).failed,0)
assert.equal(messages.length,3)
assert.match(messages[0],/Test reminder/)
assert.match(messages[1],/20°C.*Test headline/s)
assert.match(messages[2],/₹60\.00/)
assert.equal(db.prepare('SELECT dt FROM items WHERE amount=0').get().dt,'2026-12-28 17:30')
assert.deepEqual(db.prepare('SELECT at FROM schedules ORDER BY at').all().map(x=>x.at),['2026-12-28 08:00','2027-01-03 18:00'])
console.log('PASS reminder, morning briefing, weekly total, recurrence and duplicate prevention')
