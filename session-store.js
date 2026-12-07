import {createCipheriv, createDecipheriv, createHash, randomBytes} from 'node:crypto';
import {mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export const newToken = () => randomBytes(32).toString('hex');
export function sessionStore(directory, token) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid session identifier');
  const key = Buffer.from(token,'hex');
  const file = join(directory,createHash('sha256').update(key).digest('hex'));
  return {
    async load() {
      let bytes;
      try { bytes = await readFile(file); }
      catch (e) { if (e.code === 'ENOENT') return null; throw e; }
      const cipher = createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
      cipher.setAuthTag(bytes.subarray(12,28));
      const saved = JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
      if (saved.until < Date.now()) { await rm(file,{force:true}); return null; }
      return saved.cookies;
    },
    async save(cookies) {
      await mkdir(directory,{recursive:true,mode:0o700});
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm',key,iv);
      const value = JSON.stringify({until:Date.now()+30*86400000,cookies});
      const bytes = Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
      const temp = file + '.' + randomBytes(8).toString('hex');
      try {
        await writeFile(temp,Buffer.concat([iv,cipher.getAuthTag(),bytes]),{flag:'wx',mode:0o600});
        await rename(temp,file);
      } finally { await rm(temp,{force:true}); }
    },
    clear:() => rm(file,{force:true})
  };
}
