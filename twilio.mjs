import {createHmac,timingSafeEqual} from 'node:crypto'
const e=process.env
const auth=()=> 'Basic '+Buffer.from(e.TWILIO_ACCOUNT_SID+':'+e.TWILIO_AUTH_TOKEN).toString('base64')
export async function receive(req,res,enqueue){
 const end=status=>{res.writeHead(status,{'Content-Type':'text/xml'});res.end('<Response/>')}
 if(req.method!=='POST'||req.url!=='/twilio')return end(405)
 if(!e.TWILIO_AUTH_TOKEN||!e.TWILIO_WEBHOOK_URL||!e.TWILIO_ACCOUNT_SID||!e.TWILIO_FROM)return end(503)
 let raw=''
 req.setEncoding('utf8')
 for await(const chunk of req){raw+=chunk;if(raw.length>100000)return end(413)}
 const params=new URLSearchParams(raw)
 const f=Object.fromEntries(params)
 if(Object.keys(f).length!==params.size)return end(400)
 const input=e.TWILIO_WEBHOOK_URL+Object.keys(f).sort().map(k=>k+f[k]).join('')
 const expected=Buffer.from(createHmac('sha1',e.TWILIO_AUTH_TOKEN).update(input).digest('base64'))
 const got=Buffer.from(req.headers['x-twilio-signature']||'')
 if(expected.length!==got.length||!timingSafeEqual(expected,got)||f.AccountSid!==e.TWILIO_ACCOUNT_SID||f.To!=='whatsapp:'+e.TWILIO_FROM)return end(403)
 const from=/^whatsapp:\+(\d+)$/.exec(f.From)?.[1]
 if(from&&f.MessageSid){
 const m={id:f.MessageSid,from,type:'text',text:{body:f.Body||''}}
 if(f.MediaUrl0){
 const mime=f.MediaContentType0?.split(';')[0]||''
 m.type=mime.startsWith('audio/')?'audio':mime.startsWith('image/')?'image':'document'
 m.twilioMedia={url:f.MediaUrl0,mime}
 }
 const text=await enqueue(m)
 if(text){
 const safe=text.slice(0,1500).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 res.writeHead(200,{'Content-Type':'text/xml; charset=utf-8'})
 return res.end('<Response><Message>'+safe+'</Message></Response>')
 }
 }
 end(200)
}
export async function attachment({url,mime}){
 const u=new URL(url)
 if(u.origin!=='https://api.twilio.com'||!u.pathname.startsWith('/2010-04-01/Accounts/'+e.TWILIO_ACCOUNT_SID+'/Messages/')||!['image/jpeg','image/png','application/pdf','audio/ogg','audio/mpeg','audio/mp4','audio/aac'].includes(mime))throw Error('invalid media')
 const r=await fetch(u,{headers:{Authorization:auth()},signal:AbortSignal.timeout(20000)})
 if(!r.ok)throw Error('media failed')
 const chunks=[]
 let size=0
 for await(const chunk of r.body){
 if((size+=chunk.length)>6000000)throw Error('too large')
 chunks.push(chunk)
 }
 return {mimeType:mime,data:Buffer.concat(chunks).toString('base64')}
}
export async function reply(to,body,template){
 const fields={From:'whatsapp:'+e.TWILIO_FROM,To:'whatsapp:+'+to}
 if(template)Object.assign(fields,{ContentSid:e.REMINDER_TEMPLATE,ContentVariables:JSON.stringify({1:body.replace(/\s+/g,' ')})})
 else fields.Body=body
 const r=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+e.TWILIO_ACCOUNT_SID+'/Messages.json',{method:'POST',headers:{Authorization:auth()},body:new URLSearchParams(fields),redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!r.ok){
 const err=await r.json().catch(()=>({}))
 console.warn('Twilio HTTP',r.status,'code',Number(err.code))
 throw Object.assign(Error('Twilio failed'),{permanent:r.status>=400&&r.status<500&&r.status!==429})
 }
}
