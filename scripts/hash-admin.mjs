import {randomBytes,scryptSync} from 'node:crypto';
let input='';
for await(const chunk of process.stdin) input+=chunk;
const password=input.trim();
if(password.length<20)throw Error('Minimum 20 symbols');
const salt=randomBytes(16).toString('hex');
console.log(salt+':'+scryptSync(password,salt,64).toString('hex'));
