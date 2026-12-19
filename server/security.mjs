import {randomBytes, createHash, timingSafeEqual, scryptSync} from 'node:crypto';

export const hashAccess = value => createHash('sha256').update(String(value)).digest('hex');
export const newAccessKey = () => randomBytes(16).toString('hex').toUpperCase();
const eq = (a,b) => {
  const x=Buffer.from(String(a)), y=Buffer.from(String(b));
  return x.length===y.length && timingSafeEqual(x,y);
};
export function canAccess(ticket, {user, accessKey, allowLegacy=false}={}) {
  if (user?.email_confirmed_at && !ticket.anonymous) {
    if (ticket.owner_id && user.id===ticket.owner_id) return true;
    if (!ticket.access_hash && !ticket.owner_id && ticket.email && user.email?.toLowerCase()===ticket.email.toLowerCase()) return true;
  }
  if(ticket.access_hash) return typeof accessKey==='string' && /^[A-F0-9]{32}$/i.test(accessKey) && eq(ticket.access_hash,hashAccess(accessKey.toUpperCase()));
  return allowLegacy;
}
export const canManage=(staff,ticket)=>staff?.role==='super_admin'||staff?.role==='admin'||(staff?.role==='department'&&staff.units.includes(ticket.direction));
export function publicTicket(ticket,{staff=false}={}) {
  const {access_hash,owner_id,subscriptions,idempotency_hash, ...rest}=ticket;
  return {...rest,history:(rest.history||[]).map(({actor_id,...event})=>staff?{...event,actor_id}:event)};
}
export function verifyPassword(password,digest) {
  const [salt,hash]=String(digest).split(':');
  if(!/^[a-f0-9]{32}$/.test(salt||'')||!/^[a-f0-9]{128}$/.test(hash||''))return false;
  return eq(scryptSync(String(password),salt,64).toString('hex'),hash);
}
export function staffRoster(raw) {
  const rows=raw?JSON.parse(raw):[];
  if(!Array.isArray(rows))throw Error('ADMIN_ACCOUNTS_JSON must be an array');
  const ids=new Set();
  for(const a of rows){
    if(!/^[a-z0-9_.-]{3,64}$/i.test(a.id||'')||ids.has(a.id)||!['super_admin','admin','department'].includes(a.role)||!/^([a-f0-9]{32}):([a-f0-9]{128})$/.test(a.password_hash||'')||!Array.isArray(a.units)||a.units.some(x=>typeof x!=='string')|| (a.role==='department'&&!a.units.length))throw Error('Invalid staff account');
    ids.add(a.id);
  }
  if(rows.length&&!rows.some(a=>a.role==='super_admin'))throw Error('At least one super_admin required');
  return rows;
}
export function fileIsAllowed(buffer,type) {
  if(!Buffer.isBuffer(buffer)||!buffer.length)return false;
  if(type==='application/pdf')return buffer.subarray(0,5).toString()==='%PDF-';
  if(type==='image/png')return buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(type==='image/jpeg')return buffer[0]===255&&buffer[1]===216&&buffer[2]===255;
  if(type==='application/vnd.openxmlformats-officedocument.wordprocessingml.document'){
    // DOCX is a ZIP container: require Word-specific entries; this is not malware scanning.
    return buffer.subarray(0,4).equals(Buffer.from([80,75,3,4]))&&buffer.includes(Buffer.from('[Content_Types].xml'))&&buffer.includes(Buffer.from('word/document.xml'))&&!buffer.includes(Buffer.from('vbaProject.bin'));
  }
  if(type==='text/plain'){try{return !buffer.includes(0)&&!new TextDecoder('utf-8',{fatal:true}).decode(buffer).includes('\u0000')}catch{return false}}
  return false;
}
export function slaDue(priority,now=Date.now()){
  return new Date(now+({critical:4,high:24,normal:72}[priority]||72)*3600000).toISOString();
}
export function slaState(ticket,now=Date.now()){
  if(['resolved','rejected'].includes(ticket.status))return 'closed';
  const due=Date.parse(ticket.sla_due_at);
  return !Number.isFinite(due)?'unset':due<=now?'overdue':due-now<=12*3600000?'due_soon':'on_track';
}
