#!/bin/bash
set -euo pipefail
fail(){ echo "::error::$1" >&2; exit 1; }
PUBLIC_URL=${PUBLIC_URL%/}
export PUBLIC_URL
[[ "$PUBLIC_URL" == https://family-ai-4aek.onrender.com ]] || fail 'FAMILY_AI_URL must match the trusted Render origin. Check the repository variable.'
[[ -n "${N8N_SECRET:-}" ]] || fail 'Missing N8N_SECRET. Add the matching Actions repository secret.'
[[ "$N8N_SECRET" =~ ^[a-f0-9]{64}$ ]] || fail 'Invalid N8N_SECRET format. Copy only the value from Render.'
# Warm a sleeping web service before n8n starts. Never log response data.
node --input-type=module <<'JS'
try {
 const r=await fetch(process.env.PUBLIC_URL+'/ready',{
  headers:{Authorization:'Bearer '+process.env.N8N_SECRET},
  redirect:'error',signal:AbortSignal.timeout(120000)})
 if(r.status===403)throw Error('secret')
 if(!r.ok||!(await r.json()).active)throw Error('inactive')
 console.log('Render authenticated and cloud database active')
}catch(e){
 console.error(e.message==='secret'?'::error::N8N_SECRET does not match Render.':'::error::Render unavailable or cloud state inactive.')
 process.exitCode=1
}
JS
docker run --rm --entrypoint sh -e N8N_BLOCK_ENV_ACCESS_IN_NODE=false -e N8N_DIAGNOSTICS_ENABLED=false \
 -e PUBLIC_URL -e N8N_SECRET -v "$PWD/render-n8n.json:/tmp/jobs.json:ro" \
 docker.n8n.io/n8nio/n8n:3.7.6 -c 'n8n import:workflow --input=/tmp/jobs.json && n8n execute --id=FamilyCloudJobs1' >/dev/null 2>&1 || fail 'n8n execution failed. Check Render and the container registry.'
echo 'n8n delivery check completed'
