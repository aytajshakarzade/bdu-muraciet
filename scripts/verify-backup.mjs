import {createDecipheriv} from 'node:crypto'
import {readFile} from 'node:fs/promises'
const key=Buffer.from(process.env.BACKUP_KEY||'','hex')
if(key.length!==32||!process.argv[2])throw Error('BACKUP_KEY and file required')
const data=JSON.parse(await readFile(process.argv[2],'utf8'))
const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(data.iv,'hex'))
decipher.setAuthTag(Buffer.from(data.tag,'hex'))
const backup=JSON.parse(Buffer.concat([decipher.update(Buffer.from(data.ciphertext,'base64')),decipher.final()]).toString())
if(backup.version!==1||!Array.isArray(backup.tickets)||backup.tickets.some(x=>!x.ticket?.code||x.files.length!==(x.ticket.attachments||[]).length))throw Error('Invalid backup')
console.log('Authenticated backup; tickets:',backup.tickets.length)
