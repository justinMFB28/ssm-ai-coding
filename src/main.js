const { app, BrowserWindow, dialog, ipcMain, shell, Menu, safeStorage } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const { spawn } = require('child_process');
const crypto = require('crypto');
const { auditFiveMResource, FIVEM_EXPERT_PROMPT } = require('./knowledge/fivem');
const { runBenchmark } = require('./benchmark');
const { registerV4 } = require('./services/v4');
const { registerSecurity } = require('./services/security');

let root = null;
const snapshots = new Map();
const ignored = new Set(['.git', 'node_modules', 'release', 'dist', 'build', '.next', 'coverage', '.venv']);
const owner = { email: 'justinb3238@gmail.com', role: 'owner', tier: 'owner-unlimited', bypassUsageLimits: true, limits: { tasks: null, modelCalls: null, agentSteps: null, workspaces: null, attachments: null }, permissions: ['*'] };
const authenticated = new Map();
const loginAttempts = new Map();
const activeRequests = new Map();
const requireOwner = event => { const session=authenticated.get(event.sender.id);if(!session)throw new Error('Sign-in required.');if(session.expiresAt<=Date.now()){authenticated.delete(event.sender.id);throw new Error('Session expired. Sign in again.')}session.expiresAt=Date.now()+12*60*60*1000;return{...session.user,sessionExpiresAt:session.expiresAt} };
const establishSession=(event,user)=>{const session={user,expiresAt:Date.now()+12*60*60*1000};authenticated.set(event.sender.id,session);event.sender.once('destroyed',()=>authenticated.delete(event.sender.id));return{...user,sessionExpiresAt:session.expiresAt}};
const usersFile = () => dataFile('users.json');
const ownerFile = () => dataFile('owner.json');
const normalizeEmail = value => String(value||'').trim().toLowerCase();
const publicUser = user => ({ id:user.id,email:user.email,name:user.name,role:user.role,tier:user.tier||'local-free',bypassUsageLimits:Boolean(user.bypassUsageLimits),limits:user.limits||{},permissions:user.permissions,sessionExpiresAt:user.sessionExpiresAt||null,mfaEnabled:Boolean(user.mfaEnabled) });
const verifyPassword = (password,user) => { try { const supplied=crypto.scryptSync(String(password||'').slice(0,256),user.salt,64),expected=Buffer.from(user.hash,'hex');return supplied.length===expected.length&&crypto.timingSafeEqual(supplied,expected) } catch { return false } };
const safeId = value => String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
const dataFile = name => path.join(app.getPath('userData'), name);
const insideRoot = input => {
  if (!root) throw new Error('Choose a workspace first.');
  const resolved = path.resolve(root, input || '.');
  if (resolved !== root && !resolved.startsWith(root + path.sep)) throw new Error('Path is outside the workspace.');
  return resolved;
};
const readJson = async (file, fallback) => { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; } };
const writeJson = async (file, value) => { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, JSON.stringify(value, null, 2), 'utf8'); };
const auditLog = async (type, detail = {}) => { try { await fs.appendFile(dataFile('audit.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), type, root, ...detail })}\n`, 'utf8'); } catch {} };
const checkpointFile = id => dataFile(path.join('checkpoints', `${safeId(id)}.json`));
const loadPolicy = async () => root ? await readJson(path.join(root,'.ssm-ai','policy.json'),{}) : {};
const checkCommandPolicy = async command => { const policy=await loadPolicy();for(const source of policy.denyCommands||[]){let rule;try{rule=new RegExp(source,'i')}catch{continue}if(rule.test(command))throw new Error(`Command blocked by workspace policy: ${source}`)} };
const checkFilePolicy = async file => { const policy=await loadPolicy(),relative=path.relative(root,file).replaceAll('\\','/');for(const source of policy.protectedPaths||[]){let rule;try{rule=new RegExp(source,'i')}catch{continue}if(rule.test(relative))throw new Error(`File is protected by workspace policy: ${source}`)} };

registerV4({ ipcMain, BrowserWindow, getRoot:()=>root, requireUser:requireOwner, dataFile, readJson, writeJson, auditLog });
registerSecurity({ipcMain,safeStorage,dataFile,readJson,writeJson,requireUser:requireOwner,auditLog});

function createWindow() {
  const options = { width: 1500, height: 920, minWidth: 1040, minHeight: 680, backgroundColor: '#0b0d12', icon: path.join(__dirname, 'assets', 'logo.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } };
  if (process.platform === 'darwin') options.titleBarStyle = 'hiddenInset';
  const win = new BrowserWindow(options); win.loadFile(path.join(__dirname, 'index.html'));
}
async function ensureBackgroundWorker(){const heartbeat=await readJson(dataFile('worker-heartbeat.json'),{});if(Date.now()-Number(heartbeat.at||0)<45000)return heartbeat;const child=spawn(process.execPath,[path.join(__dirname,'worker.js'),'--data',app.getPath('userData'),'--root',root||''],{detached:true,stdio:'ignore',windowsHide:true,env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}});child.unref();await auditLog('worker.start',{pid:child.pid});return{pid:child.pid,starting:true}}

const sendMenu = action => BrowserWindow.getFocusedWindow()?.webContents.send('menu:action', action);
function installMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'New Task', accelerator: 'CmdOrCtrl+N', click: () => sendMenu('new') },
      { label: 'Open Folder…', accelerator: 'CmdOrCtrl+O', click: () => sendMenu('open') },
      { type: 'separator' }, { label: 'FiveM Resource Audit', accelerator: 'CmdOrCtrl+Shift+F', click: () => sendMenu('fivem') },
      { label: 'Check for Updates…', click: () => sendMenu('updates') }, { type: 'separator' },
      process.platform === 'darwin' ? { role: 'close' } : { role: 'quit' }
    ]},
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    { label: 'Help', submenu: [
      { label: 'Getting Started', click: () => sendMenu('getting-started') }, { label: 'FiveM Development Guide', click: () => sendMenu('fivem-help') },
      { label: 'Install or Fix Ollama', click: () => sendMenu('ollama') }, { label: 'Plugin Guide', click: () => sendMenu('plugins') },
      { type: 'separator' }, { label: 'Stars & Stripes Mods Website', click: () => shell.openExternal('https://starsstripesmods.com') }, { label: 'About SSM-AI-Coding', click: () => sendMenu('about') }
    ]}
  ]));
}

app.whenReady().then(async () => {
  const saved = await readJson(dataFile('settings.json'), {});
  try { if (saved.root) { await fs.access(saved.root); root = path.resolve(saved.root); } } catch {}
  await ensureBackgroundWorker();installMenu(); createWindow(); app.on('activate', () => BrowserWindow.getAllWindows().length || createWindow());
});
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());

ipcMain.handle('auth:login', async (event, { email, password }) => {
  const wanted=normalizeEmail(email),attempt=loginAttempts.get(wanted)||{count:0,windowStart:Date.now(),blockedUntil:0};if(attempt.blockedUntil>Date.now())return{ok:false,error:`Too many attempts. Try again after ${new Date(attempt.blockedUntil).toLocaleTimeString()}.`};if(Date.now()-attempt.windowStart>15*60*1000){attempt.count=0;attempt.windowStart=Date.now()}const users=await readJson(usersFile(),{});let user=wanted===owner.email?await readJson(ownerFile(),null):Object.values(users).find(x=>x.email===wanted);
  if(!user||!verifyPassword(password,user)){attempt.count++;if(attempt.count>=5)attempt.blockedUntil=Date.now()+15*60*1000;loginAttempts.set(wanted,attempt);await auditLog('auth.login_failed',{email:wanted,count:attempt.count});return{ok:false,error:attempt.blockedUntil>Date.now()?'Too many attempts. Account sign-in is temporarily locked.':undefined}}
  loginAttempts.delete(wanted);const sessionUser=establishSession(event,user);await auditLog('auth.login',{userId:user.id});return{ok:true,user:publicUser(sessionUser)};
});
ipcMain.handle('auth:register', async (event, { name,email,password }) => {
  const cleanEmail=normalizeEmail(email),cleanName=String(name||'').trim().slice(0,80),secret=String(password||'');if(!cleanName)return{ok:false,error:'Display name is required.'};if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail))return{ok:false,error:'Enter a valid email address.'};if(secret.length<10)return{ok:false,error:'Password must be at least 10 characters.'};if(secret.length>256)return{ok:false,error:'Password is too long.'};
  const users=await readJson(usersFile(),{}),existingOwner=await readJson(ownerFile(),null);if((cleanEmail===owner.email&&existingOwner)||Object.values(users).some(x=>x.email===cleanEmail))return{ok:false,error:'An account with that email already exists.'};const id=cleanEmail===owner.email?'owner':crypto.randomUUID(),salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(secret,salt,64).toString('hex'),user=cleanEmail===owner.email?{id,name:cleanName,email:cleanEmail,salt,hash,...owner,createdAt:Date.now()}:{id,name:cleanName,email:cleanEmail,salt,hash,role:'user',permissions:['workspace.read','workspace.write','terminal.approved','chat','attachments','benchmark'],createdAt:Date.now(),onboardingComplete:false};if(id==='owner')await writeJson(ownerFile(),user);else{users[id]=user;await writeJson(usersFile(),users)}const sessionUser=establishSession(event,user);await auditLog('auth.register',{userId:id});return{ok:true,user:publicUser(sessionUser)};
});
ipcMain.handle('auth:me', event => { try{return publicUser(requireOwner(event))}catch{return null} });
ipcMain.handle('worker:status',async event=>{requireOwner(event);const heartbeat=await readJson(dataFile('worker-heartbeat.json'),{});return{...heartbeat,online:Date.now()-Number(heartbeat.at||0)<45000}});
ipcMain.handle('worker:start',async event=>{requireOwner(event);return ensureBackgroundWorker()});
ipcMain.handle('workspace:choose', async event => {
  requireOwner(event);
  const picked = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
  if (picked.canceled) return null; root = path.resolve(picked.filePaths[0]); await writeJson(dataFile('settings.json'), { root }); return root;
});
ipcMain.handle('workspace:get', () => root);
ipcMain.handle('attachments:choose', async event => {
  requireOwner(event); const picked=await dialog.showOpenDialog({properties:['openFile','multiSelections'],filters:[{name:'All supported files',extensions:['txt','md','json','js','ts','jsx','tsx','lua','py','html','css','xml','yml','yaml','toml','cfg','ini','sql','csv','log','png','jpg','jpeg','webp','gif','pdf']},{name:'All files',extensions:['*']}]});
  if(picked.canceled)return[];const textExt=new Set(['.txt','.md','.json','.js','.ts','.jsx','.tsx','.lua','.py','.html','.css','.xml','.yml','.yaml','.toml','.cfg','.ini','.sql','.csv','.log','.env','.gitignore']);const imageMime={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'};const result=[];
  for(const file of picked.filePaths.slice(0,12)){const stat=await fs.stat(file),ext=path.extname(file).toLowerCase(),base={name:path.basename(file),size:stat.size,extension:ext};if(stat.size>10*1024*1024){result.push({...base,kind:'unsupported',warning:'File exceeds the 10 MB attachment limit.'});continue}if(imageMime[ext]){result.push({...base,kind:'image',mime:imageMime[ext],data:(await fs.readFile(file)).toString('base64')})}else if(textExt.has(ext)||stat.size<512*1024){const content=await fs.readFile(file,'utf8');result.push({...base,kind:'text',content:content.slice(0,300000),truncated:content.length>300000})}else result.push({...base,kind:'unsupported',warning:'Binary attachment included as metadata only.'})}
  await auditLog('attachments.choose',{count:result.length,names:result.map(x=>x.name)});return result;
});
ipcMain.handle('workspace:tree', async () => {
  const walk = async (dir, depth = 0) => {
    if (depth > 5) return [];
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return Promise.all(entries.filter(e => !ignored.has(e.name)).slice(0, 300).map(async e => ({ name: e.name, path: path.relative(root, path.join(dir, e.name)), directory: e.isDirectory(), children: e.isDirectory() ? await walk(path.join(dir, e.name), depth + 1) : undefined })));
  }; return walk(insideRoot('.'));
});
ipcMain.handle('workspace:map', async () => {
  const files = [], extensions = {}, important = [], symbols = [];
  const walk = async dir => { for (const e of await fs.readdir(dir, { withFileTypes: true })) { if (ignored.has(e.name) || files.length >= 3000) continue; const full = path.join(dir, e.name); if (e.isDirectory()) await walk(full); else { const relative = path.relative(root, full).replaceAll('\\', '/'); files.push(relative); const ext = path.extname(e.name).toLowerCase() || '[none]'; extensions[ext] = (extensions[ext] || 0) + 1; if (/^(package\.json|pyproject\.toml|cargo\.toml|go\.mod|fxmanifest\.lua|readme|dockerfile|server\.cfg)/i.test(e.name)) important.push(relative); if (/\.(js|ts|lua|py)$/i.test(e.name)) { let text=''; try { text=(await fs.readFile(full,'utf8')).slice(0,250000); } catch {} for (const m of text.matchAll(/(?:function|class|def|exports?\.[\w.]+\s*=)\s*([A-Za-z_$][\w$]*)?/g)) if (symbols.length < 500) symbols.push({ file: relative, name: m[1] || m[0].slice(0,80) }); } } } };
  await walk(insideRoot('.')); return { fileCount: files.length, extensions, important, symbols, sample: files.slice(0,500) };
});
ipcMain.handle('workspace:guidance', async () => { const agents=[],skills=[];const walk=async(dir,depth=0)=>{if(depth>6)return;for(const e of await fs.readdir(dir,{withFileTypes:true})){if(ignored.has(e.name))continue;const full=path.join(dir,e.name);if(e.isDirectory())await walk(full,depth+1);else if(e.name==='AGENTS.md')agents.push({path:path.relative(root,full).replaceAll('\\','/'),content:(await fs.readFile(full,'utf8')).slice(0,50000)});else if(e.name==='SKILL.md'&&full.includes(`${path.sep}.ssm-ai${path.sep}skills${path.sep}`))skills.push({path:path.relative(root,full).replaceAll('\\','/'),content:(await fs.readFile(full,'utf8')).slice(0,50000)})}};await walk(insideRoot('.'));return{agents,skills,policy:await loadPolicy()} });
ipcMain.handle('file:read', async (_, file) => fs.readFile(insideRoot(file), 'utf8'));
ipcMain.handle('file:preview', async (_, { file, content }) => { let before = ''; try { before = await fs.readFile(insideRoot(file), 'utf8'); } catch {} return { file, before, after: String(content) }; });
ipcMain.handle('file:write', async (event, { file, content }) => {
  requireOwner(event);
  const target = insideRoot(file);await checkFilePolicy(target);let before = null; try { before = await fs.readFile(target, 'utf8'); } catch {}
  const id = `${Date.now()}-${Math.random()}`; snapshots.set(id, { target, before });
  await writeJson(checkpointFile(id), { id, target, before, createdAt: Date.now() });
  await fs.mkdir(path.dirname(target), { recursive: true }); await fs.writeFile(target, String(content), 'utf8'); await auditLog('file.write', { file: path.relative(root, target), checkpoint: id }); return { checkpoint: id };
});
ipcMain.handle('file:patch-preview', async (_, { file, replacements }) => {
  const before = await fs.readFile(insideRoot(file), 'utf8'); let after = before;
  for (const item of replacements || []) { if (!item.old || !after.includes(item.old)) throw new Error('Patch context was not found; reread the file.'); after = after.replace(item.old, item.new ?? ''); }
  return { file, before, after };
});
ipcMain.handle('file:undo', async (event, id) => { requireOwner(event); const item = snapshots.get(id) || await readJson(checkpointFile(id), null); if (!item) throw new Error('Checkpoint expired.'); if (item.before === null) await fs.rm(item.target, { force: true }); else await fs.writeFile(item.target, item.before, 'utf8'); snapshots.delete(id); await fs.rm(checkpointFile(id), { force: true }); await auditLog('file.undo', { checkpoint: id }); return true; });
ipcMain.handle('file:checkpoints', async () => { const dir=dataFile('checkpoints');let names=[];try{names=await fs.readdir(dir)}catch{}const items=[];for(const name of names.filter(x=>x.endsWith('.json')).slice(-100)){const item=await readJson(path.join(dir,name),null);if(item)items.push({id:item.id,file:root&&item.target.startsWith(root)?path.relative(root,item.target):item.target,createdAt:item.createdAt})}return items.sort((a,b)=>b.createdAt-a.createdAt); });
ipcMain.handle('workspace:search', async (_, query) => {
  if (!query || query.length > 200) return []; const hits = [];
  const walk = async dir => { if (hits.length >= 200) return; for (const e of await fs.readdir(dir, { withFileTypes: true })) { if (ignored.has(e.name)) continue; const full = path.join(dir, e.name); if (e.isDirectory()) await walk(full); else { let stat; try { stat = await fs.stat(full); } catch { continue; } if (stat.size > 1024 * 1024) continue; let content; try { content = await fs.readFile(full, 'utf8'); } catch { continue; } content.split(/\r?\n/).forEach((line, i) => { if (hits.length < 200 && line.toLowerCase().includes(query.toLowerCase())) hits.push({ path: path.relative(root, full), line: i + 1, text: line.trim().slice(0, 300) }); }); } } };
  await walk(insideRoot('.')); return hits;
});

const runCaptured = (command, stream) => new Promise(resolve => {
  const child = spawn(command, { cwd: insideRoot('.'), shell: true, windowsHide: true }); let output = '';
  const push = chunk => { const text = chunk.toString(); output += text; if (stream) stream(text); if (output.length > 2_000_000) child.kill(); };
  child.stdout.on('data', push); child.stderr.on('data', push); child.on('close', code => resolve({ code, output })); child.on('error', e => resolve({ code: -1, output: String(e) }));
});
ipcMain.handle('terminal:run', async (event, command) => { requireOwner(event);await checkCommandPolicy(String(command));return runCaptured(command,text=>event.sender.send('terminal:data',text)) });
ipcMain.handle('git:summary', async () => ({ status: await runCaptured('git status --short --branch'), diff: await runCaptured('git diff --stat') }));
const gitFixed=(args,cwd)=>new Promise(resolve=>{const child=spawn('git',args,{cwd:cwd||insideRoot('.'),shell:false,windowsHide:true});let output='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);child.on('close',code=>resolve({code,output}));child.on('error',e=>resolve({code:-1,output:String(e)}))});
const safeGitName=value=>{const name=String(value||'').trim();if(!/^[a-zA-Z0-9._/-]{1,120}$/.test(name)||name.includes('..'))throw new Error('Invalid Git name.');return name};
ipcMain.handle('git:details',async()=>({status:await gitFixed(['status','--short','--branch']),branches:await gitFixed(['branch','--format=%(refname:short)']),worktrees:await gitFixed(['worktree','list','--porcelain']),log:await gitFixed(['log','-12','--pretty=format:%h%x09%an%x09%s'])}));
ipcMain.handle('git:stage',async(event,files)=>{requireOwner(event);const safe=(files||[]).map(x=>path.relative(root,insideRoot(x)));return gitFixed(['add','--',...safe])});
ipcMain.handle('git:unstage',async(event,files)=>{requireOwner(event);const safe=(files||[]).map(x=>path.relative(root,insideRoot(x)));return gitFixed(['restore','--staged','--',...safe])});
ipcMain.handle('git:commit',async(event,message)=>{requireOwner(event);const text=String(message||'').trim().slice(0,500);if(!text)throw new Error('Commit message is required.');return gitFixed(['commit','-m',text])});
ipcMain.handle('git:branch',async(event,name)=>{requireOwner(event);return gitFixed(['switch','-c',safeGitName(name)])});
ipcMain.handle('git:checkout',async(event,name)=>{requireOwner(event);return gitFixed(['switch',safeGitName(name)])});
ipcMain.handle('git:push',async event=>{requireOwner(event);return gitFixed(['push','-u','origin','HEAD'])});
ipcMain.handle('git:worktree-create',async(event,name)=>{requireOwner(event);const branch=safeGitName(name),repo=path.basename(root),target=path.join(path.dirname(root),'.ssm-worktrees',repo,branch.replaceAll('/','-'));await fs.mkdir(path.dirname(target),{recursive:true});const result=await gitFixed(['worktree','add','-b',branch,target]);return{...result,path:target}});
ipcMain.handle('tests:detect', async () => {
  const found = [];
  const exists = async p => { try { await fs.access(insideRoot(p)); return true; } catch { return false; } };
  if (await exists('package.json')) { const pkg = await readJson(insideRoot('package.json'), {}); const pm = await exists('pnpm-lock.yaml') ? 'pnpm' : await exists('yarn.lock') ? 'yarn' : 'npm run'; if (pkg.scripts?.test) found.push({ name: 'JavaScript tests', command: pm === 'npm run' ? 'npm test' : `${pm} test` }); if (pkg.scripts?.lint) found.push({ name: 'Lint', command: `${pm} lint` }); if (pkg.scripts?.check) found.push({ name: 'Checks', command: `${pm} check` }); }
  if (await exists('pyproject.toml') || await exists('pytest.ini')) found.push({ name: 'Python tests', command: 'python -m pytest' });
  if (await exists('Cargo.toml')) found.push({ name: 'Rust tests', command: 'cargo test' });
  if (await exists('go.mod')) found.push({ name: 'Go tests', command: 'go test ./...' });
  return found;
});
ipcMain.handle('quality:diagnose', async (_, file) => {
  const target=insideRoot(file), ext=path.extname(target).toLowerCase(), issues=[];let text='';try{text=await fs.readFile(target,'utf8')}catch(error){return [{severity:'error',message:error.message}]}
  if(ext==='.json'){try{JSON.parse(text)}catch(error){issues.push({severity:'error',message:`Invalid JSON: ${error.message}`})}}
  if(['.js','.cjs'].includes(ext)){const result=await runCaptured(`node --check "${target.replaceAll('"','\\"')}"`);if(result.code!==0)issues.push({severity:'error',message:result.output.slice(0,4000)})}
  if(ext==='.lua'){const pairs=[['(',')'],['[',']'],['{','}']];for(const [open,close] of pairs){const a=(text.match(new RegExp(`\\${open}`,'g'))||[]).length,b=(text.match(new RegExp(`\\${close}`,'g'))||[]).length;if(a!==b)issues.push({severity:'warning',message:`Possible unmatched ${open}${close}: ${a} opening, ${b} closing.`})}if(/while\s+true\s+do[\s\S]{0,300}(?!Wait\s*\()/i.test(text))issues.push({severity:'warning',message:'Possible hot loop without a visible Wait call.'})}
  return issues;
});
ipcMain.handle('web:fetch', async (_, url) => {
  const parsed = new URL(url); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only HTTP(S) URLs are allowed.');
  const res = await fetch(parsed, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'SSM-AI-Coding/1.0' } }); if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = (await res.text()).slice(0, 1_000_000); const text = raw.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return { url: res.url, title: (raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || res.url).trim(), text: text.slice(0, 100000) };
});
ipcMain.handle('browser:inspect', async (_, url) => {
  const parsed = new URL(url); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only HTTP(S) URLs are allowed.');
  if (/^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|\[?::1\]?)/i.test(parsed.hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(parsed.hostname)) throw new Error('Private network addresses are blocked.');
  const page = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: true } });
  try {
    await Promise.race([page.loadURL(parsed.toString()), new Promise((_, reject) => setTimeout(() => reject(new Error('Browser timed out.')), 20000))]);
    return await page.webContents.executeJavaScript(`({title:document.title,text:(document.body?.innerText||'').slice(0,100000),url:location.href})`, true);
  } finally { if (!page.isDestroyed()) page.destroy(); }
});

const sessionsPath = () => dataFile('sessions.json');
ipcMain.handle('sessions:list', async event => { const user=requireOwner(event),all=await readJson(sessionsPath(),{});return Object.values(all).filter(x=>x.userId===user.id).sort((a,b)=>b.updatedAt-a.updatedAt).map(({messages,...x})=>x) });
ipcMain.handle('sessions:get', async (event,id) => { const user=requireOwner(event),item=(await readJson(sessionsPath(),{}))[safeId(id)];return item?.userId===user.id?item:null });
ipcMain.handle('sessions:save', async (event,session) => { const user=requireOwner(event),all=await readJson(sessionsPath(),{}),id=safeId(session.id)||`${Date.now()}`,messages=(session.messages||[]).slice(-100).map(m=>({role:m.role,content:String(m.content||'').slice(0,120000),hadImages:Boolean(m.images?.length)}));all[id]={id,userId:user.id,title:String(session.title||'New task').slice(0,100),root,model:session.model,messages,updatedAt:Date.now()};await writeJson(sessionsPath(),all);return all[id] });
ipcMain.handle('sessions:delete', async (event,id) => { const user=requireOwner(event),all=await readJson(sessionsPath(),{}),key=safeId(id);if(all[key]?.userId===user.id)delete all[key];await writeJson(sessionsPath(),all);return true });
ipcMain.handle('plugins:list', async () => {
  if (!root) return []; const dir = insideRoot('.ssm-ai/plugins'); let entries; try { entries = await fs.readdir(dir); } catch { return []; }
  const plugins = []; for (const name of entries.filter(x => x.endsWith('.json')).slice(0, 30)) { const item = await readJson(path.join(dir, name), null); if (item?.name && item?.prompt) plugins.push({ name: String(item.name).slice(0, 60), description: String(item.description || '').slice(0, 200), prompt: String(item.prompt).slice(0, 10000) }); } return plugins;
});
ipcMain.handle('fivem:audit', async () => auditFiveMResource(insideRoot('.'), fs));
ipcMain.handle('fivem:prompt', () => FIVEM_EXPERT_PROMPT);
ipcMain.handle('update:check', async () => {
  try {
    const res = await fetch('https://api.github.com/repos/justinMFB28/ssm-ai-coding/releases/latest', { signal: AbortSignal.timeout(12000), headers: { accept: 'application/vnd.github+json', 'user-agent': 'SSM-AI-Coding' } });
    if (!res.ok) throw new Error(`Update service returned ${res.status}`); const latest = await res.json(); const version = String(latest.tag_name || '').replace(/^v/i, '');
    return { ok: true, current: app.getVersion(), latest: version, available: version && version !== app.getVersion(), url: latest.html_url };
  } catch (error) { return { ok: false, current: app.getVersion(), message: `${error.message}. Connect the GitHub release repository to enable automatic notices.` }; }
});

ipcMain.handle('ollama:models', async () => { const res = await fetch('http://127.0.0.1:11434/api/tags'); if (!res.ok) throw new Error('Ollama is not responding.'); return (await res.json()).models || []; });
ipcMain.handle('ollama:status', async () => { try { const res=await fetch('http://127.0.0.1:11434/api/tags',{signal:AbortSignal.timeout(3000)});if(!res.ok)throw new Error();const models=(await res.json()).models||[];return{online:true,models} } catch { return{online:false,models:[]} } });
ipcMain.handle('ollama:start', async event => { requireOwner(event);const command=process.platform==='darwin'?'open':'ollama',args=process.platform==='darwin'?['-a','Ollama']:['serve'];const result=await new Promise(resolve=>{const child=spawn(command,args,{detached:true,stdio:'ignore',windowsHide:true});child.once('error',error=>resolve({ok:false,message:`Could not start Ollama automatically: ${error.message}`}));child.once('spawn',()=>{child.unref();resolve({ok:true})})});if(result.ok)await auditLog('ollama.start');return result });
ipcMain.handle('ollama:pull', async (event, model) => { requireOwner(event);const name=String(model||'').trim();if(!/^[a-zA-Z0-9._:/-]{2,100}$/.test(name))throw new Error('Invalid model name.');const res=await fetch('http://127.0.0.1:11434/api/pull',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,stream:true})});if(!res.ok||!res.body)throw new Error(await res.text());const reader=res.body.getReader(),decoder=new TextDecoder();let pending='',last={};while(true){const{done,value}=await reader.read();if(done)break;pending+=decoder.decode(value,{stream:true});const lines=pending.split('\n');pending=lines.pop();for(const line of lines)if(line.trim()){last=JSON.parse(line);event.sender.send('ollama:pull-progress',{model,status:last.status,completed:last.completed||0,total:last.total||0})}}await auditLog('ollama.pull',{model:name});return last });
ipcMain.handle('onboarding:get', async event => { const user=requireOwner(event),all=await readJson(dataFile('onboarding.json'),{});return{complete:Boolean(all[user.id]?.complete),completedAt:all[user.id]?.completedAt||null} });
ipcMain.handle('onboarding:complete', async event => { const user=requireOwner(event),all=await readJson(dataFile('onboarding.json'),{});all[user.id]={complete:true,completedAt:Date.now()};await writeJson(dataFile('onboarding.json'),all);return true });
const ollamaOnce = async payload => { const res = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...payload, stream: false }) }); if (!res.ok) throw new Error(await res.text()); return (await res.json()).message?.content || ''; };
ipcMain.handle('ollama:parallel', async (_, { model, task, roles }) => Promise.all((roles || []).slice(0, 3).map(async role => ({ role, content: await ollamaOnce({ model, messages: [{ role: 'system', content: `You are the ${role} specialist. Analyze independently, be concrete, and do not invent tool results.` }, { role: 'user', content: task }] }) }))));
ipcMain.handle('ollama:chat', async (event, { requestId, ...payload }) => {
  const controller=new AbortController();activeRequests.set(requestId,controller);
  try { const res = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...payload, stream: true }), signal: controller.signal }); if (!res.ok || !res.body) throw new Error(await res.text());
    const reader = res.body.getReader(); const decoder = new TextDecoder(); let pending = '', full = '';
    while (true) { const { done, value } = await reader.read(); if (done) break; pending += decoder.decode(value, { stream: true }); const lines = pending.split('\n'); pending = lines.pop(); for (const line of lines) if (line.trim()) { const data = JSON.parse(line); const chunk = data.message?.content || ''; full += chunk; event.sender.send('ollama:chunk', { requestId, chunk }); } }
    return full;
  } finally { activeRequests.delete(requestId); }
});
ipcMain.handle('ollama:cancel', async (_, requestId) => { const controller=activeRequests.get(requestId);if(controller){controller.abort();activeRequests.delete(requestId);await auditLog('task.cancel',{requestId});return true}return false; });
ipcMain.handle('audit:recent', async () => { try { return (await fs.readFile(dataFile('audit.jsonl'),'utf8')).trim().split('\n').slice(-200).map(x=>JSON.parse(x)); } catch { return []; } });
ipcMain.handle('benchmark:run', async (event, { model }) => { requireOwner(event);const report=await runBenchmark({adapter:'ssm',model,onProgress:message=>event.sender.send('benchmark:progress',message)});const file=dataFile(path.join('benchmarks',`${Date.now()}-${safeId(model)}.json`));await writeJson(file,report);await auditLog('benchmark.complete',{model,total:report.total,maxTotal:report.maxTotal});return{...report,savedTo:file} });
ipcMain.handle('benchmark:list', async () => { const dir=dataFile('benchmarks');let names=[];try{names=await fs.readdir(dir)}catch{}const reports=[];for(const name of names.filter(x=>x.endsWith('.json')).slice(-50)){const r=await readJson(path.join(dir,name),null);if(r)reports.push({...r,savedTo:path.join(dir,name)})}return reports.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))) });
ipcMain.handle('external:open', (_, url) => shell.openExternal(url));
