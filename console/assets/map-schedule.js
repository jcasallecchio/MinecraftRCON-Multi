(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const form = el('mapScheduleForm'), status = el('mapScheduleStatus'), save = el('mapScheduleSave');
  if (!form) return;
  async function request(settings) {
    const options = {credentials:'same-origin', cache:'no-store'};
    if (settings) {
      options.method = 'POST';
      options.headers = {'Content-Type':'application/json', 'X-CSRF-Token':document.querySelector('meta[name="csrf-token"]').content};
      options.body = JSON.stringify(settings);
    }
    const response = await fetch('map_schedule.php', options);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'Falha na agenda.');
    return data.settings;
  }
  function render(settings) {
    el('mapScheduleEnabled').checked = settings.enabled;
    el('mapScheduleInterval').value = String(settings.interval_minutes);
    el('mapScheduleSkip').checked = settings.skip_unchanged;
  }
  window.loadMapSchedule = async () => {
    save.disabled = true;
    try { render(await request()); status.textContent = ''; save.disabled = false; }
    catch (error) { status.textContent = error.message; }
  };
  form.addEventListener('submit', async event => {
    event.preventDefault(); save.disabled = true;
    try {
      render(await request({enabled:el('mapScheduleEnabled').checked,
        interval_minutes:Number(el('mapScheduleInterval').value), skip_unchanged:el('mapScheduleSkip').checked}));
      status.textContent = 'Agenda salva. O gerador aplicará a configuração automaticamente.';
    } catch (error) { status.textContent = error.message; }
    finally { save.disabled = false; }
  });
})();
