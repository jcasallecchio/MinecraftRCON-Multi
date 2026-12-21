(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const status = text => { el('voiceAdminStatus').textContent = text; };
  async function action(name, body) {
    const instance = el('instancePicker').value;
    const csrf = document.querySelector('meta[name="csrf-token"]').content;
    const response = await fetch('api.php?action=' + name + '&instance_id=' + encodeURIComponent(instance), {
      method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},
      body:JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message || 'Falha na solicitação.');
    return result;
  }
  el('saveSleep').onclick = async () => {
    const value = Number(el('sleepPercentage').value);
    if (el('sleepPercentage').value === '' || !Number.isInteger(value) || value < 0 || value > 100) {
      status('Informe um número de 0 a 100.'); return;
    }
    try {
      const result = await action('sleep-rule', {percentage:value});
      status((result.sent ? 'Comando enviado. Confira a resposta do Bedrock. ' : 'Comando não enviado. ') +
        (result.output || []).join(' '));
    } catch (error) { status(error.message); }
  };
  el('createVoiceInvite').onclick = async () => {
    el('voiceInviteResult').hidden = true;
    el('voiceInviteCode').value = '';
    try {
      const result = await action('voice-invite', {name:el('voicePlayer').value.trim()});
      el('voiceInviteCode').value = result.code;
      el('voiceInviteResult').hidden = false;
      status('Convite criado. Compartilhe o código em canal privado.');
    } catch (error) { status(error.message); }
  };
  el('copyVoiceInvite').onclick = async () => {
    try { await navigator.clipboard.writeText(el('voiceInviteCode').value); status('Código copiado.'); }
    catch (_) { el('voiceInviteCode').select(); status('Selecione e copie o código.'); }
  };
  el('instancePicker').addEventListener('change', () => {
    el('voiceInviteResult').hidden = true; el('voiceInviteCode').value = ''; status('');
  });
})();
