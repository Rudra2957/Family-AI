#!/bin/bash
set -euo pipefail
umask 077
dir=${1:?Provide a backup directory outside the repository}
mkdir -p "$dir"
dest=$(mktemp "$dir/family-XXXXXXXX")
docker run --rm --network none -v gharai_family:/source:ro node:24-alpine node -e "const {DatabaseSync,backup}=require('node:sqlite');const d=new DatabaseSync('/source/ghar.sqlite',{readOnly:true});backup(d,'/tmp/snapshot').then(()=>process.stdout.write(require('fs').readFileSync('/tmp/snapshot')))" > "$dest"
node --input-type=module - "$dest" <<'JS'
import {DatabaseSync} from 'node:sqlite'
const db=new DatabaseSync(process.argv[2],{readOnly:true})
if(db.prepare('pragma integrity_check').get().integrity_check!=='ok')throw Error('Backup integrity failure')
for(const t of ['members','items','entries','schedules','inbox','draft','history','cursor_tg','invites'])console.log(t,db.prepare('select count(*) n from '+t).get().n)
JS
mv "$dest" "$dest.sqlite"
echo "$dest.sqlite"
