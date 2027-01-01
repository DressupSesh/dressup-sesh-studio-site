(() => {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const handoff = params.get('handoff') || '';
  const status = document.getElementById('legacy-beta-status');
  const studio = new URL('/studio.html', window.location.origin);

  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(handoff)) {
    const source = [params.get('source'), params.get('ref')]
      .map(value => (value || '').toLowerCase())
      .find(value => /^[a-z0-9][a-z0-9_-]{0,79}$/.test(value) && !value.startsWith('promo-'));
    if (source) studio.searchParams.set('source', source);
    window.location.replace(studio.href);
    return;
  }

  // Older verification emails return here with an authenticated Beta handoff.
  const config = window.DRESSUP_CONFIG || {};
  if (!window.supabase || !config.supabaseUrl || !config.supabasePublishableKey) {
    status.textContent = 'Could not finish verification here. Open Studio to sign in or use the support link below.';
    return;
  }

  const client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
  let finishing = false;
  status.textContent = 'Finishing verification. Open Studio to sign in if this link has expired.';

  async function finishHandoff(session) {
    if (!session || finishing) return;
    finishing = true;
    try {
      const response = await fetch(`${config.supabaseUrl}/functions/v1/save-beta-profile`, {
        method: 'POST',
        headers: {
          apikey: config.supabasePublishableKey,
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ handoff }),
      });
      if (!response.ok) throw new Error('Could not finish verification.');
      // Keep the existing successful handoff to the Studio entry point.
      window.location.replace('/?beta=welcome');
    } catch {
      finishing = false;
      status.textContent = 'Could not finish verification here. Open Studio to sign in or use the support link below.';
    }
  }

  void client.auth.getSession().then(({ data }) => finishHandoff(data?.session)).catch(() => {
    status.textContent = 'Could not finish verification here. Open Studio to sign in or use the support link below.';
  });
  client.auth.onAuthStateChange((_event, session) => { void finishHandoff(session); });
})();
