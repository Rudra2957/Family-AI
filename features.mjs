import {setDefaultAutoSelectFamilyAttemptTimeout} from 'node:net'
setDefaultAutoSelectFamilyAttemptTimeout(4500)
export const helpText=`Family AI • Ask in English, Hindi or Hinglish.
“Spent ₹80 on milk” or “Remind me daily at 7 am to walk”. Confirm with YES or CANCEL.
/report • monthly expenses
/list • reminders   /stop 12 • stop reminder 12
/note idea   /todo call Dad   /buy milk
/notes   /todos   /shopping   /done 12
/weather Delhi   /news   /week
/morning 08:00 Delhi • daily briefing
/weekly 18:00 • Sunday expense summary
/morning off   /weekly off   /forget • clear chat memory
All schedules use IST. Only send data you want Gemini to process.`
async function read(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error('feed unavailable')
 return r
}
export async function weather(city){
 if(!city||city.length>70)return 'Try /weather Chandigarh'
 try{
 const [p]=(await (await read('https://geocoding-api.open-meteo.com/v1/search?count=1&name='+encodeURIComponent(city))).json()).results
 const {current:c,daily:d}=await (await read('https://api.open-meteo.com/v1/forecast?latitude='+p.latitude+'&longitude='+p.longitude+'&timezone=auto&forecast_days=1&current=temperature_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max')).json()
 return p.name+', '+p.country+' • '+c.temperature_2m+'°C now, '+d.temperature_2m_min[0]+'–'+d.temperature_2m_max[0]+'°C today. Rain chance '+d.precipitation_probability_max[0]+'% (Open-Meteo)'
 }catch{return 'Weather unavailable. Check the city or try later.'}
}
export async function news(){
 try{
 const xml=await (await read('https://feeds.bbci.co.uk/news/world/asia/india/rss.xml')).text()
 const stories=xml.split('<item>').slice(1,4).map(x=>{
 const title=x.split('<title>')[1].split('</title>')[0].replace('<![CDATA[','').replace(']]>','').replaceAll('&amp;','&')
 const url=x.split('<link>')[1].split('</link>')[0].split('#')[0]
 return title+'\n'+url
 })
 if(stories.length)return 'BBC India\n'+stories.join('\n')
 }catch{}
 return 'News unavailable right now.'
}
const fmt=d=>d.toISOString().slice(0,16).replace('T',' ')
const date=s=>new Date(s.replace(' ','T')+':00Z')
export function next(dt,repeat,anchor,now){
 const d=date(dt)
 if(!['daily','weekly','monthly'].includes(repeat))return null
 do{
 if(repeat==='monthly'){
 d.setUTCDate(1)
 d.setUTCMonth(d.getUTCMonth()+1)
 const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()
 d.setUTCDate(Math.min(anchor,last))
 }else d.setUTCDate(d.getUTCDate()+(repeat==='daily'?1:7))
 }while(fmt(d)<=now)
 return fmt(d)
}
export function features(db,q){
 db.exec(`CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY AUTOINCREMENT,u TEXT,kind TEXT,body TEXT);
 CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,u TEXT,turn TEXT);
 CREATE TABLE IF NOT EXISTS schedules(u TEXT,kind TEXT,at TEXT,city TEXT,PRIMARY KEY(u,kind));`)
 if(!q('PRAGMA table_info(items)').some(x=>x.name==='repeat_rule'))db.exec('ALTER TABLE items ADD COLUMN repeat_rule TEXT; ALTER TABLE items ADD COLUMN anchor INTEGER')
 function show(u,kind){
 return q('SELECT * FROM entries WHERE u=? AND kind=? ORDER BY id DESC LIMIT 10',u,kind).map(x=>'#'+x.id+' '+x.body).join('\n')||'List empty.'
 }
 function week(u,now){
 const start=date(now)
 start.setUTCDate(start.getUTCDate()-6)
 const rows=q('SELECT substr(dt,1,10) day,sum(amount) total FROM items WHERE u=? AND amount>0 AND dt>=? AND dt<=? GROUP BY day ORDER BY day',u,fmt(start).slice(0,10),now)
 return 'Last 7 days • ₹'+(rows.reduce((a,b)=>a+b.total,0)/100).toFixed(2)+'\n'+rows.map(x=>x.day+' ₹'+(x.total/100).toFixed(2)).join('\n')
 }
 async function command(u,text,now){
 const [name,...rest]=text.trim().split(/\s+/)
 const cmd=name.toLowerCase(),arg=rest.join(' ')
 if(cmd==='/forget'){q('DELETE FROM history WHERE u=?',u);return 'Chat memory cleared. Saved records remain.'}
 if(cmd==='/news')return news()
 if(cmd==='/weather')return weather(arg)
 if(cmd==='/week')return week(u,now)
 if(cmd==='/stop')return q('UPDATE items SET sent=1 WHERE id=? AND u=? AND amount=0 AND sent=0 RETURNING id',arg,u).length?'Reminder stopped.':'No such active reminder.'
 if(cmd==='/done')return q('DELETE FROM entries WHERE id=? AND u=? RETURNING id',arg,u).length?'Removed.':'No such list item.'
 const kind=({'/notes':'note','/todos':'todo','/shopping':'buy'})[cmd]
 if(typeof kind==='string')return show(u,kind)
 if(['/note','/todo','/buy'].includes(cmd)){
 if(!arg||arg.length>280)return 'Add 1–280 characters after '+cmd
 const [row]=q('INSERT INTO entries(u,kind,body) VALUES(?,?,?) RETURNING id',u,cmd.slice(1),arg)
 return 'Saved #'+row.id+' • '+arg
 }
 if(cmd==='/morning'||cmd==='/weekly'){
 if(arg==='off'){q('DELETE FROM schedules WHERE u=? AND kind=?',u,cmd);return cmd+' disabled.'}
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(rest[0])||arg.length>75)return helpText
 const at=date(now.slice(0,11)+rest[0])
 if(fmt(at)<=now)at.setUTCDate(at.getUTCDate()+1)
 if(cmd==='/weekly')at.setUTCDate(at.getUTCDate()+(7-at.getUTCDay())%7)
 q('INSERT OR REPLACE INTO schedules VALUES(?,?,?,?)',u,cmd,fmt(at),rest.slice(1).join(' '))
 return 'Next '+cmd+' • '+fmt(at)+' IST'
 }
 if(cmd.startsWith('/'))return helpText
 }
 async function deliver(now,send,allowed){
 for(const row of q('SELECT * FROM schedules WHERE at<=? ORDER BY at LIMIT 5',now)){
 const {u,kind,at,city}=row
 if(!allowed(u))continue
 const weekly=kind==='/weekly'
 const body=weekly?week(u,now):['Good morning!',...await Promise.all([city?weather(city):'',news()]),'To do',show(u,'todo').slice(0,900)].filter(Boolean).join('\n')
 if(!q('SELECT 1 FROM schedules WHERE u=? AND kind=? AND at=?',u,kind,at).length)continue
 await send(u,body)
 q('UPDATE schedules SET at=? WHERE u=? AND kind=? AND at=?',next(at,weekly?'weekly':'daily',1,now),u,kind,at)
 }
 }
 return {command,deliver}
}
