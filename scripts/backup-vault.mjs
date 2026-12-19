/** Export an encrypted backup; run only on a trusted server with authorized storage access. */
import {createCipheriv,randomBytes} from 'node:crypto'
import {writeFile} from 'node:fs/promises'
import {list,readFile} from '../server/vault.mjs'
const key=Buffer.from(process.env.BACKUP_KEY||'','hex')
if(key.length!==32||!process.argv[2])throw Error('BACKUP_KEY (32-byte hex) and output path required')
const records=await list()
const tickets=[]
for(const a of records){
  const files=[]
  for(let i=0;i<(a.attachments||[]).length;i++){
    const bytes=await readFile(a.code,i)
    if(!bytes)throw Error('Backup incomplete: missing attachment')
    files.push(bytes.toString('base64'))
  }
  tickets.push({ticket:a,files})
}
const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,iv)
const payload=Buffer.from(JSON.stringify({version:1,createdAt:new Date().toISOString(),tickets}))
const ciphertext=Buffer.concat([cipher.update(payload),cipher.final()])
await writeFile(process.argv[2],JSON.stringify({version:1,iv:iv.toString('hex'),tag:cipher.getAuthTag().toString('hex'),ciphertext:ciphertext.toString('base64')}),{mode:0o600,flag:'wx'})
console.log('Encrypted backup created; tickets:',tickets.length)
