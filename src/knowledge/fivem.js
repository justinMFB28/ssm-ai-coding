const path = require('path');

const FIVEM_EXPERT_PROMPT = `FiveM expert mode is always active. You build complete, production-ready resources for Lua 5.4 and modern fxserver. Support QBCore, ESX Legacy, Qbox/qbx_core, NeonCore, and standalone through a bridge layer when multiple frameworks are requested.

Non-negotiable build rules:
- Always inspect existing server resources and conventions before choosing APIs. For NeonCore, learn its exports/events from the workspace; never invent undocumented functions.
- Create every required file: fxmanifest.lua, config/bridge files, client and server code, SQL when persistence is required, and complete NUI HTML/CSS/JS/assets when UI is requested.
- Use fx_version 'cerulean', game 'gta5', lua54 'yes', explicit files/ui_page/dependencies, and correct load order.
- QBCore: use documented exports and Functions APIs; validate Player exists; keep money/items/permissions authoritative on the server.
- Qbox: prefer qbx_core exports/modules, numeric job grades, ox_lib/ox_inventory conventions, and never access core-owned database tables or modify core code.
- ESX: target maintained ESX Legacy imports/exports, validate xPlayer, and keep privileged logic server-side.
- NUI: keep overlays hidden by default, show only after an explicit message, pair every browser fetch callback with RegisterNUICallback, always call cb, provide Escape/close behavior, release SetNuiFocus on close/resource stop, use GetParentResourceName, and never leave a full-screen opaque body visible at startup.
- Security: never trust client prices, rewards, job, identifiers, entity ownership, or arbitrary event payloads. Rate-limit exploitable net events and validate type/range/server state.
- Performance: avoid zero-wait loops, cache stable values, use zones/state bags/events, clean entities/threads/focus on resource stop.
- Before finishing, call fivem_validate, fix every error, run available syntax/tests, and provide install order plus dependencies.`;

async function auditFiveMResource(root, fs) {
  const issues = [], files = [];
  const walk = async dir => { for (const e of await fs.readdir(dir, { withFileTypes: true })) { if (['.git','node_modules','release'].includes(e.name)) continue; const full = path.join(dir,e.name); if (e.isDirectory()) await walk(full); else files.push(full); if (files.length > 1500) return; } };
  await walk(root); const rel = p => path.relative(root,p).replaceAll('\\','/'); const manifestPath = files.find(f => /(^|[\\/])fxmanifest\.lua$/i.test(f));
  if (!manifestPath) return { framework: 'unknown', errors: [{ file: 'fxmanifest.lua', message: 'Missing fxmanifest.lua.' }], warnings: [], summary: 'Not a complete FiveM resource.' };
  const read = async f => { try { return await fs.readFile(f,'utf8'); } catch { return ''; } }; const manifest = await read(manifestPath); const allText = (await Promise.all(files.filter(f=>/\.(lua|js|html|css)$/i.test(f)).slice(0,500).map(read))).join('\n');
  const errors=[],warnings=[]; if(!/fx_version\s+['"]cerulean['"]/i.test(manifest))warnings.push({file:rel(manifestPath),message:"Use fx_version 'cerulean'."}); if(!/game\s+['"]gta5['"]/i.test(manifest))errors.push({file:rel(manifestPath),message:"Missing game 'gta5'."});
  const ui = manifest.match(/ui_page\s+['"]([^'"]+)['"]/i)?.[1]; if(ui){const target=path.join(path.dirname(manifestPath),ui);try{await fs.access(target)}catch{errors.push({file:rel(manifestPath),message:`ui_page points to missing file: ${ui}`})}if(!/window\.addEventListener\s*\(\s*['"]message['"]/i.test(allText))warnings.push({file:ui,message:'NUI has no message listener; it may never open correctly.'});if(!/GetParentResourceName\s*\(/.test(allText))warnings.push({file:ui,message:'NUI callbacks should use GetParentResourceName().'});if(/body\s*\{[^}]*background\s*:\s*(?!transparent)/is.test(allText)&&!/display\s*:\s*none/i.test(allText))warnings.push({file:ui,message:'Possible black screen: full NUI body is visible with a background at startup.'});if(/SetNuiFocus\s*\(\s*true/i.test(allText)&&!/SetNuiFocus\s*\(\s*false/i.test(allText))errors.push({file:'client',message:'NUI focus is enabled but never released.'});}
  const browserCallbacks=[...allText.matchAll(/fetch\s*\([^\n]*\/([\w-]+)/g)].map(x=>x[1]);for(const cb of browserCallbacks)if(!new RegExp(`RegisterNUICallback\\s*\\(\\s*['"]${cb}['"]`).test(allText))errors.push({file:'NUI',message:`Browser callback '${cb}' has no RegisterNUICallback handler.`});
  if(/RegisterNUICallback/.test(allText)&&!(/cb\s*\(/.test(allText)))warnings.push({file:'client',message:'NUI callbacks must always call cb(...) to prevent hanging requests.'});
  const framework=/qbx_core/i.test(allText)?'qbox':/qb-core|QBCore/i.test(allText)?'qbcore':/es_extended|\bESX\b/i.test(allText)?'esx':/neon.?core|NeonCore/i.test(allText)?'neoncore':'standalone';
  if(framework==='qbox'&&/(SELECT|UPDATE|INSERT)[^\n]*(players|player_vehicles)/i.test(allText))errors.push({file:'server',message:'Qbox resource directly accesses core-owned tables; use qbx_core exports.'}); if(framework==='qbox'&&/grade\s*=\s*['"]\d+['"]/.test(allText))warnings.push({file:'config',message:'Qbox job grades should be numbers, not strings.'});
  if(/RegisterNetEvent[\s\S]{0,250}(AddMoney|AddItem|RemoveMoney)/i.test(allText)&&!/type\s*\(|tonumber\s*\(/i.test(allText))warnings.push({file:'server',message:'Reward-capable net event may lack payload validation.'});
  return { framework, errors, warnings, files: files.map(rel), summary: `${errors.length} errors, ${warnings.length} warnings; detected ${framework}.` };
}
module.exports={auditFiveMResource,FIVEM_EXPERT_PROMPT};
