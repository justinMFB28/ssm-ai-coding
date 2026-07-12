const gitText = result => result?.output || (typeof result === 'string' ? result : JSON.stringify(result, null, 2));
async function refreshGitPanel() {
  showPanel('git');
  $('#gitOutput').textContent = 'Loading repository status…';
  try {
    const details = await api.gitDetails();
    $('#gitOutput').textContent = ['STATUS',gitText(details.status),'BRANCHES',gitText(details.branches),'WORKTREES',gitText(details.worktrees),'RECENT COMMITS',gitText(details.log)].join('\n\n');
  } catch (error) { $('#gitOutput').textContent = error.message; }
}
async function gitAction(label, action) {
  if (!state.root) return showInfo('Git', 'Choose a workspace first.');
  if (!await approve(label)) return;
  $('#gitOutput').textContent = `${label}…`;
  try { const result = await action(); $('#gitOutput').textContent = gitText(result); await refreshGitPanel(); }
  catch (error) { $('#gitOutput').textContent = error.message; }
}
$('#gitTab').onclick = refreshGitPanel;
$('#gitRefresh').onclick = refreshGitPanel;
$('#gitStageAll').onclick = () => gitAction('Stage every changed file?', () => api.gitStage(['.']));
$('#gitCommit').onclick = () => gitAction(`Commit staged changes as "${$('#gitMessage').value.trim()}"?`, () => api.gitCommit($('#gitMessage').value));
$('#gitPush').onclick = () => gitAction('Push the current branch to origin?', () => api.gitPush());
$('#gitBranch').onclick = () => gitAction(`Create and switch to branch ${$('#gitBranchName').value.trim()}?`, () => api.gitBranch($('#gitBranchName').value));
$('#gitWorktree').onclick = () => gitAction(`Create an isolated worktree for ${$('#gitBranchName').value.trim()}?`, () => api.gitWorktree($('#gitBranchName').value));
const originalOpenWorkspace = $('#open').onclick;
$('#open').onclick = async () => { await originalOpenWorkspace(); if (state.root) state.guidance = await api.guidance(); };

async function refreshV4() {
  const [capabilities,jobs,terminals,automations,memory]=await Promise.all([api.v4.capabilities(),api.v4.agents.list(),api.v4.terminals.list(),api.v4.automations.list(),api.v4.memory.get()]);
  $('#v4Capability').textContent=`Worktree agents · persistent shells · automations · MCP · visual browser · semantic index`;
  $('#v4Agents').textContent=jobs.length?jobs.map(x=>`${x.id} · ${x.status} · ${x.branch||'preparing'}\n${x.summary||x.error||x.diff||x.task}`).join('\n\n'):'No agent jobs yet.';
  $('#v4TerminalSelect').innerHTML=terminals.map(x=>`<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}${x.closed?' (closed)':''}</option>`).join('');
  $('#v4Automations').textContent=automations.length?automations.map(x=>`${x.name} · every ${x.minutes}m · ${x.enabled?'enabled':'paused'}\n${x.lastResult||x.lastError||''}`).join('\n\n'):'No automations.';
  $('#v4Memory').value=memory.instructions||'';
}
$('#v4Btn').onclick=async()=>{await refreshV4();$('#v4Dialog').showModal()};$('#v4Close').onclick=()=>$('#v4Dialog').close();
$('#v4StartAgents').onclick=async()=>{const tasks=$('#v4AgentTasks').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(!tasks.length)return;const model=$('#model').value==='auto'?routeModel(tasks.join(' ')):$('#model').value;await api.v4.agents.start({tasks,model});await refreshV4()};
$('#v4NewTerminal').onclick=async()=>{await api.v4.terminals.create({name:$('#v4TerminalName').value,cwd:'.'});await refreshV4()};
$('#v4TerminalSend').onclick=async()=>{const id=$('#v4TerminalSelect').value,input=$('#v4TerminalInput').value;if(id&&input){await api.v4.terminals.write({id,input});$('#v4TerminalInput').value=''}};
$('#v4AutoSave').onclick=async()=>{await api.v4.automations.save({name:$('#v4AutoName').value,payload:$('#v4AutoPayload').value,minutes:Number($('#v4AutoMinutes').value),kind:'command'});await refreshV4()};
$('#v4MemorySave').onclick=async()=>{await api.v4.memory.save({instructions:$('#v4Memory').value,preferences:[]});$('#v4IndexOutput').textContent='Memory saved.'};
$('#v4Index').onclick=async()=>{$('#v4IndexOutput').textContent='Indexing…';const index=await api.v4.semanticIndex();$('#v4IndexOutput').textContent=`${index.files} files · ${index.symbols.length} symbols\n`+index.symbols.slice(0,30).map(x=>`${x.name} · ${x.file}`).join('\n')};
api.onV4Agent(data=>{if($('#v4Agents'))$('#v4Agents').textContent+=`\n${data.id}: ${data.text}`});api.onV4Terminal(data=>{if(data.id===$('#v4TerminalSelect').value)$('#v4TerminalOutput').textContent+=data.text});
let v4BrowserId=null;$('#v4BrowserGo').onclick=async()=>{try{if(!v4BrowserId)v4BrowserId=(await api.v4.browser.create()).id;const result=await api.v4.browser.act({id:v4BrowserId,action:'navigate',url:$('#v4BrowserUrl').value});$('#v4BrowserImage').src=result.screenshot;$('#v4BrowserOutput').textContent=`${result.title}\n${result.url}`}catch(e){$('#v4BrowserOutput').textContent=e.message}};
$('#v4Integrations').onclick=async()=>{try{const [plugins,mcp]=await Promise.all([api.v4.plugins(),api.v4.mcp.list()]);$('#v4IntegrationOutput').textContent=`PLUGINS\n${JSON.stringify(plugins,null,2)}\n\nMCP SERVERS\n${JSON.stringify(mcp,null,2)}`}catch(e){$('#v4IntegrationOutput').textContent=e.message}};
$('#v4ImageGenerate').onclick=async()=>{try{const result=await api.v4.imageGenerate({prompt:$('#v4ImagePrompt').value});$('#v4IntegrationOutput').textContent=JSON.stringify(result,null,2)}catch(e){$('#v4IntegrationOutput').textContent=e.message}};
