const crypto=require('crypto');
function registerSecurity({ipcMain,safeStorage,dataFile,readJson,writeJson,requireUser,auditLog}){
  const vaultFile=()=>dataFile('secure-vault.json');
  const keyName=value=>String(value||'').trim().replace(/[^a-zA-Z0-9._-]/g,'').slice(0,80);
  const protect=value=>{if(!safeStorage.isEncryptionAvailable())throw new Error('Operating-system encryption is unavailable. Refusing to store this secret.');return safeStorage.encryptString(String(value)).toString('base64')};
  const reveal=value=>safeStorage.decryptString(Buffer.from(value,'base64'));
  ipcMain.handle('security:status',event=>{const user=requireUser(event);return{userId:user.id,osEncryption:safeStorage.isEncryptionAvailable(),sessionExpiresAt:user.sessionExpiresAt||null,mfa:Boolean(user.mfaEnabled),vault:'os-encrypted'}});
  ipcMain.handle('security:vault:list',async event=>{const user=requireUser(event),prefix=`${user.id}:`;return Object.keys(await readJson(vaultFile(),{})).filter(key=>key.startsWith(prefix)).map(key=>key.slice(prefix.length))});
  ipcMain.handle('security:vault:set',async(event,{key,value})=>{const user=requireUser(event),name=keyName(key);if(!name)throw new Error('Secret name is required.');const all=await readJson(vaultFile(),{});all[`${user.id}:${name}`]={ciphertext:protect(value),updatedAt:Date.now()};await writeJson(vaultFile(),all);await auditLog('security.vault.set',{userId:user.id,key:name});return true});
  ipcMain.handle('security:vault:get',async(event,key)=>{const user=requireUser(event),name=keyName(key),item=(await readJson(vaultFile(),{}))[`${user.id}:${name}`];if(!item)return null;await auditLog('security.vault.read',{userId:user.id,key:name});return reveal(item.ciphertext)});
  ipcMain.handle('security:vault:delete',async(event,key)=>{const user=requireUser(event),name=keyName(key),all=await readJson(vaultFile(),{});delete all[`${user.id}:${name}`];await writeJson(vaultFile(),all);await auditLog('security.vault.delete',{userId:user.id,key:name});return true});
  ipcMain.handle('security:token',event=>{const user=requireUser(event);return crypto.createHash('sha256').update(`${user.id}:${user.email}:${user.sessionExpiresAt}`).digest('hex')});
}
module.exports={registerSecurity};
