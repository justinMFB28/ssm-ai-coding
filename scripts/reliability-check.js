const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { auditFiveMResource } = require('../src/knowledge/fivem');

async function main() {
  const root = path.resolve(__dirname, '..');
  const [mainCore, v4Service, securityService, preload, rendererCore, account, platform, html] = await Promise.all(['src/main.js','src/services/v4.js','src/services/security.js','src/preload.js','src/renderer.js','src/account.js','src/platform.js','src/index.html'].map(f => fs.readFile(path.join(root,f),'utf8')));
  const mainSource = `${mainCore}\n${v4Service}\n${securityService}`;
  const renderer = `${rendererCore}\n${account}\n${platform}`;
  const handlers = new Set([...mainSource.matchAll(/ipcMain\.handle\(['"]([^'"]+)/g)].map(x => x[1]));
  const invoked = new Set([...preload.matchAll(/ipcRenderer\.invoke\(['"]([^'"]+)/g)].map(x => x[1]));
  const missingHandlers = [...invoked].filter(x => !handlers.has(x));
  if (missingHandlers.length) throw new Error(`Preload invokes missing handlers: ${missingHandlers.join(', ')}`);
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(x => x[1]));
  const referenced = new Set([...renderer.matchAll(/\$\(['"]#([\w-]+)['"]\)/g)].map(x => x[1]));
  const missingIds = [...referenced].filter(x => !ids.has(x));
  if (missingIds.length) throw new Error(`Renderer references missing HTML IDs: ${missingIds.join(', ')}`);

  const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'ssm-fivem-'));
  await fs.mkdir(path.join(fixture,'html'));
  await fs.writeFile(path.join(fixture,'fxmanifest.lua'), "fx_version 'cerulean'\ngame 'gta5'\nui_page 'html/index.html'\nfiles {'html/index.html','html/app.js','html/style.css'}\nclient_script 'client.lua'\n");
  await fs.writeFile(path.join(fixture,'client.lua'), "SetNuiFocus(true, true)\nRegisterNUICallback('close', function(data, cb) cb({ok=true}) end)\n");
  await fs.writeFile(path.join(fixture,'html/index.html'), '<body><script src="app.js"></script></body>');
  await fs.writeFile(path.join(fixture,'html/app.js'), "window.addEventListener('message',()=>{}); fetch(`https://${GetParentResourceName()}/missing`)");
  await fs.writeFile(path.join(fixture,'html/style.css'), 'body { background: black; }');
  const report = await auditFiveMResource(fixture, fs);
  await fs.rm(fixture, { recursive: true, force: true });
  if (!report.errors.some(x => /focus|callback/i.test(x.message))) throw new Error('FiveM audit failed to detect broken NUI focus/callback behavior.');
  if (!report.warnings.some(x => /black screen/i.test(x.message))) throw new Error('FiveM audit failed to detect likely NUI black screen.');
  console.log(JSON.stringify({ ok:true, ipcHandlers:handlers.size, rendererIds:referenced.size, fiveMDetections:{ errors:report.errors.length, warnings:report.warnings.length } }, null, 2));
}
main().catch(error => { console.error(error.stack || error); process.exit(1); });
