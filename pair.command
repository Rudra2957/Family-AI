#!/bin/bash
set -eu
cd "$(dirname "$0")"
link=$(docker compose exec -T assistant node --input-type=module <<'JS'
import {DatabaseSync} from 'node:sqlite'
import {api} from './telegram.mjs'
const me=await api('getMe')
const db=new DatabaseSync('/data/ghar.sqlite')
const code=crypto.randomUUID().replaceAll('-','')
db.prepare('DELETE FROM invites WHERE expires<=?').run(Date.now())
db.prepare('INSERT INTO invites VALUES(?,?)').run(code,Date.now()+1800000)
console.log('https://t.me/'+me.username+'?start='+code)
JS
)
echo "Private invitation expires in 30 minutes. Tap Start in Telegram."
echo "$link"
open "$link"
