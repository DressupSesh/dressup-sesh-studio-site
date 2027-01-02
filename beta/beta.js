(async () => {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const handoff = params.get('handoff') || '';
  const status = document.getElementById('legacy-beta-status');
  const studio = new URL('/studio.html', window.location.origin);

  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(handoff)) {
    const source = [params.get('source'), params.get('ref')]
      .map(value => (value || '').toLowerCase())
      .find(value => /^[a-z0-9][a-z0-9_-]{0,79}$/.test(value) && !value.startsWith('promo-'));
    studio.searchParams.set('intent', 'signup');
    if (source) studio.searchParams.set('source', source);
    window.location.replace(studio.href);
    return;
  }

  // Older verification emails return here with an authenticated Beta handoff.
  const config = window.DRESSUP_CONFIG || {};
  const verificationError = 'Could not finish verification here. Sign in to Studio or use the support link below.';
  if (!config.supabaseUrl || !config.supabasePublishableKey) {
    status.textContent = verificationError;
    return;
  }

  status.textContent = 'Finishing verification. Sign in to Studio if this link has expired.';
  if (!window.supabase) {
    const loaded = await new Promise(resolve => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/dist/umd/supabase.min.js';
      script.onload = () => resolve(Boolean(window.supabase));
      script.onerror = () => resolve(false);
      document.head.append(script);
    });
    if (!loaded) {
      status.textContent = verificationError;
      return;
    }
  }

  const client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
  let finishing = false;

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
      status.textContent = verificationError;
    }
  }

  void client.auth.getSession().then(({ data }) => finishHandoff(data?.session)).catch(() => {
    status.textContent = verificationError;
  });
  client.auth.onAuthStateChange((_event, session) => { void finishHandoff(session); });
})();
