// Offline verification. Never connects to or modifies a live database.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const file=process.argv[2];
if(!file){console.error('Usage: node crm/scripts/verify-backup.mjs <full-backup.json>');process.exit(1)}
try{
 const backup=JSON.parse(fs.readFileSync(file,'utf8'));
 if(backup.schemaVersion!==4||backup.includesFileContents!==true||backup.includesAuthentication!==false||!backup.records||!Array.isArray(backup.attachments))throw Error('Not a full Holiday Host backup.');
 const ids=new Set();
 for(const a of backup.attachments){
  if(typeof a.documentId!=='string'||ids.has(a.documentId)||typeof a.contentBase64!=='string')throw Error('Invalid attachment inventory.');
  ids.add(a.documentId);
  const row=backup.records.documents?.find(x=>x.id===a.documentId);
  if(!row||row.data.objectPath!==a.objectPath||row.data.size!==a.size)throw Error('Attachment does not match its record.');
  const bytes=Buffer.from(a.contentBase64,'base64');
  if(bytes.length!==a.size||bytes.toString('base64')!==a.contentBase64||createHash('sha256').update(bytes).digest('hex')!==a.sha256)throw Error('Attachment size or digest mismatch.');
 }
 const expected=(backup.records.documents||[]).filter(d=>d.data?.objectPath);
 if(expected.length!==ids.size||expected.some(d=>!ids.has(d.id)))throw Error('An attachment is missing.');
 console.log('Backup verified: '+Object.values(backup.records).reduce((sum,rows)=>sum+rows.length,0)+' records, '+ids.size+' attachments. No records restored.');
}catch(error){console.error('Verification failed: '+error.message);process.exitCode=1}
