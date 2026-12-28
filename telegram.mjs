const root='https://api.telegram.org/'
const token=process.env.TELEGRAM_TOKEN
export async function api(method,params={}){
 const res=await fetch(root+'bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(12000)})
 const data=await res.json()
 if(!data.ok)throw Object.assign(Error('Telegram rejected request'),{status:res.status,permanent:[400,403].includes(res.status)})
 return data.result
}
export async function attachment({id,mimeType}){
 if(!['image/jpeg','image/png','audio/ogg','audio/mpeg','audio/mp4','application/pdf'].includes(mimeType))throw Error('Unsupported type')
 const file=await api('getFile',{file_id:id})
 if(!(file.file_size<=6000000)||!file.file_path)throw Error('Invalid file size')
 const res=await fetch(root+'file/bot'+token+'/'+file.file_path,{redirect:'error',signal:AbortSignal.timeout(20000)})
 if(!res.ok)throw Error('Download failed')
 return {mimeType,data:Buffer.from(await res.arrayBuffer()).toString('base64')}
}
export function setup(db){
 db.exec(`CREATE TABLE IF NOT EXISTS members(u TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY,expires INTEGER);
 CREATE TABLE IF NOT EXISTS cursor_tg(singleton INTEGER PRIMARY KEY,pos INTEGER);`)
}
export async function poll(db,call=api){
 const offset=db.prepare('SELECT pos FROM cursor_tg').get()?.pos||0
 const updates=await call('getUpdates',{offset,limit:30,timeout:0,allowed_updates:['message']})
 accept(db,updates)
}
export function accept(db,updates,webhook=false){
 db.exec('BEGIN IMMEDIATE')
 try{
 for(const update of updates){
 if(!webhook)db.prepare('INSERT OR REPLACE INTO cursor_tg VALUES(1,?)').run(update.update_id+1)
 const m=update.message
 if(m?.chat?.type!=='private'||!m.from?.id||m.from.id!==m.chat.id||m.from.is_bot)continue
 const u='tg:'+m.from.id
 if(db.prepare('SELECT 1 FROM inbox WHERE id=?').get('tg:'+update.update_id))continue
 const code=m.text?.match(/^\/start ([a-f0-9]{32})$/)?.[1]
 if(code&&db.prepare('DELETE FROM invites WHERE code=? AND expires>?').run(code,Date.now()).changes)
 db.prepare('INSERT OR IGNORE INTO members VALUES(?)').run(u)
 if(!db.prepare('SELECT 1 FROM members WHERE u=?').get(u))continue
 const file=m.voice||m.photo?.at(-1)||m.document||m.audio
 const msg={type:'text',text:{body:m.text?.replace(/^\/(start|help)$/i,'help').replace(/^\/(report|yes|list|cancel)$/i,'$1')||'help'}}
 if(code)msg.text.body='help'
 if(file){
 msg.type=m.photo?'image':m.document?'document':'audio'
 msg.text.body=m.caption||''
 msg.telegramMedia={id:file.file_id,mimeType:m.photo?'image/jpeg':file.mime_type?.split(';')[0]||'audio/ogg'}
 }
 db.prepare('INSERT OR IGNORE INTO inbox(id,u,data) VALUES(?,?,?)').run('tg:'+update.update_id,u,JSON.stringify(msg))
 }
 db.exec('COMMIT')
 }catch(err){db.exec('ROLLBACK');throw err}
}
