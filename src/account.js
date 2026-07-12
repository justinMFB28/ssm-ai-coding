let authMode = 'signin';
const refreshOllamaWizard = async () => {
  const status = await api.ollamaStatus();
  $('#ollamaState').textContent = status.online ? (status.models.length ? `Connected · ${status.models.length} model${status.models.length === 1 ? '' : 's'} installed` : 'Ollama connected · no models installed') : 'Ollama is offline';
  $('.setup-status').classList.toggle('online', status.online);
  return status;
};
showOllama = async () => { await refreshOllamaWizard(); if (!$('#ollamaDialog').open) $('#ollamaDialog').showModal(); };
initApp = async () => {
  state.fivemPrompt = await api.fivemPrompt();
  state.memory = await api.v4.memory.get();
  let connected = await loadModels();
  if (!connected) { const started = await api.startOllama(); if (started.ok) { await new Promise(resolve => setTimeout(resolve, 2200)); connected = await loadModels(); } }
  const onboarding = await api.onboarding();
  if (connected && state.models.length && !onboarding.complete) { await api.completeOnboarding(); onboarding.complete = true; }
  await loadSessions(); state.root = await api.currentWorkspace();
  if (state.root) { $('#workspace').textContent = state.root; [state.plugins,state.guidance] = await Promise.all([api.plugins(),api.guidance()]); await refreshTree(); }
  if (!connected || !state.models.length || !onboarding.complete) showOllama();
  api.checkUpdates().then(result => { if (result.ok && result.available) { state.updateUrl = result.url; $('#updateBody').textContent = `Version ${result.latest} is available. You have ${result.current}.`; $('#updateOpen').hidden = false; $('#updateDialog').showModal(); } });
};
function setAuthMode(mode) {
  authMode = mode; const create = mode === 'create';
  $('#showSignIn').classList.toggle('active', !create); $('#showCreate').classList.toggle('active', create);
  document.querySelectorAll('.create-field').forEach(x => x.hidden = !create);
  $('#authTitle').textContent = create ? 'Create your account' : 'Sign in'; $('#authSubmit').textContent = create ? 'Create account' : 'Sign in';
  $('#loginPassword').autocomplete = create ? 'new-password' : 'current-password'; $('#loginError').textContent = '';
}
$('#showSignIn').onclick = () => setAuthMode('signin'); $('#showCreate').onclick = () => setAuthMode('create');
$('#loginForm').onsubmit = async event => {
  event.preventDefault(); $('#loginError').textContent = authMode === 'create' ? 'Creating account…' : 'Signing in…';
  const email = $('#loginEmail').value, password = $('#loginPassword').value;
  if (authMode === 'create' && password !== $('#confirmPassword').value) { $('#loginError').textContent = 'Passwords do not match.'; return; }
  const result = authMode === 'create' ? await api.register($('#registerName').value, email, password) : await api.login(email, password);
  $('#loginPassword').value = ''; $('#confirmPassword').value = '';
  if (!result.ok) { $('#loginError').textContent = result.error || 'Email or password is incorrect.'; return; }
  state.owner = result.user; $('#ownerChip').textContent = result.user.bypassUsageLimits ? 'OWNER · UNLIMITED' : result.user.role.toUpperCase(); $('#ownerChip').title = `${result.user.name} · ${result.user.email}${result.user.bypassUsageLimits?' · Unlimited tasks, model calls, workspaces, and account usage':''}`;
  $('#loginGate').hidden = true; await initApp();
};
$('#status').onclick = showOllama;
$('#ollamaStart').onclick = async () => { $('#ollamaState').textContent = 'Starting Ollama…';const result=await api.startOllama();if(!result.ok){$('#ollamaState').textContent=result.message;return}setTimeout(refreshOllamaWizard,1800); };
$('#ollamaRetry').onclick = async () => { const online = await loadModels(); await refreshOllamaWizard(); if (online && state.models.length) { await api.completeOnboarding(); $('#ollamaDialog').close(); } };
$('#ollamaPull').onclick = async () => {
  const model = $('#ollamaModel').value.trim(); if (!model) return; $('#ollamaPull').disabled = true; $('#pullProgress span').textContent = `Starting ${model}…`;
  try { await api.pullModel(model); await loadModels(); await api.completeOnboarding(); await refreshOllamaWizard(); $('#pullProgress span').textContent = 'Model ready'; setTimeout(() => $('#ollamaDialog').close(), 700); }
  catch (error) { $('#pullProgress span').textContent = `Download failed: ${error.message}`; }
  finally { $('#ollamaPull').disabled = false; }
};
api.onPullProgress(data => { const percent = data.total ? Math.round(data.completed / data.total * 100) : 0; $('#pullProgress div').style.width = `${percent}%`; $('#pullProgress span').textContent = `${data.status || 'Downloading'}${data.total ? ` · ${percent}%` : ''}`; });
