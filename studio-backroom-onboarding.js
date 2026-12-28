(() => {
  'use strict';

  const panel = document.getElementById('onboarding-email-report');
  if (!panel) return;
  const dataBox = panel.querySelector('#onboarding-email-data');
  const status = panel.querySelector('#onboarding-email-status');
  const refresh = panel.querySelector('#onboarding-email-refresh');
  const rows = Array.from(panel.querySelectorAll('[data-email-kind]'));
  const cells = Array.from(panel.querySelectorAll('[data-period]'));
  const counts = new Intl.NumberFormat('en-US');
  const timestamps = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short',
  });
  let request = 0;

  function clear() {
    request++;
    dataBox.hidden = true;
    refresh.disabled = false;
    status.textContent = 'Owner verification required.';
    cells.forEach(cell => { cell.textContent = ''; });
  }

  async function load() {
    if (!window.DRESSUP_STUDIO_ADMIN || !window.DRESSUP_SUPABASE) return;
    const current = ++request;
    refresh.disabled = true;
    status.textContent = 'Refreshing email counts…';
    try {
      const { data, error } = await window.DRESSUP_SUPABASE.rpc('studio_admin_onboarding_email_report');
      if (current !== request || !window.DRESSUP_STUDIO_ADMIN) return;
      if (error) throw error;

      const timestamp = new Date(data?.as_of);
      const entries = rows.flatMap(row => Array.from(row.querySelectorAll('[data-period]'), cell => ({
        cell, count: data?.reminders?.[row.dataset.emailKind]?.[cell.dataset.period],
      })));
      if (!Number.isFinite(timestamp.getTime()) || entries.some(({ count }) => !Number.isSafeInteger(count) || count < 0)) {
        throw new Error('Invalid onboarding email report');
      }

      entries.forEach(({ cell, count }) => { cell.textContent = counts.format(count); });
      status.textContent = 'Updated ' + timestamps.format(timestamp) + ' Pacific.';
      dataBox.hidden = false;
    } catch (error) {
      if (current !== request || !window.DRESSUP_STUDIO_ADMIN) return;
      dataBox.hidden = true;
      cells.forEach(cell => { cell.textContent = ''; });
      status.textContent = 'Email counts could not load. Refresh to try again.';
      if (error?.code === '42501') window.dispatchEvent(new Event('studio:admin-denied'));
    } finally {
      if (current === request) refresh.disabled = false;
    }
  }

  refresh.addEventListener('click', load);
  window.addEventListener('studio:admin-ready', load);
  window.addEventListener('studio:admin-locked', clear);
  window.addEventListener('pagehide', clear);
  window.addEventListener('pageshow', event => { if (event.persisted) void load(); });
  if (window.DRESSUP_STUDIO_ADMIN) void load();
})();
