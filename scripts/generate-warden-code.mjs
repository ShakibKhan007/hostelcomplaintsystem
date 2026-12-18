import { randomBytes, createHash } from 'node:crypto';

// Administrator utility. No network access and no files written.
const code = randomBytes(20).toString('hex').toUpperCase();
const key = createHash('sha256').update(code).digest('hex');
console.log('Keep both values private. Do not commit them.');
console.log('Shared Warden Master Code', code);
console.log('system_config/wardenMaster field masterKey', key);
