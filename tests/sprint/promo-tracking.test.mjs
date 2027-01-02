import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { createPhoneAuth } from '../../sms-auth.mjs';

const code = 'promo-tiktok-20261230';
const ui = name => fs.readFileSync(new URL('../../' + name, import.meta.url), 'utf8');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

function track(url, originalSource) {
  const payloads = [];
  const storage = new Map([['studio_first_source', originalSource]]);
  vm.runInNewContext(ui('campaign-analytics.js'), {
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    location: new URL(url),
    crypto, URLSearchParams,
    window: { addEventListener() {} },
    fetch: async (_url, options) => { payloads.push(JSON.parse(options.body)); },
  });
  return { payloads, storage };
}

test('explicit promo visits count under that promo even with a different prior source', () => {
  const result = track(`https://dressupsesh.studio/studio.html?promo=1&source=${code}`, 'earlier-campaign');
  assert.equal(result.payloads.length, 1);
  assert.equal(result.payloads[0].event, 'site_view');
  assert.equal(result.payloads[0].code, code);
  assert.equal(result.payloads[0].path, '/studio.html');
  assert.equal(result.storage.get('studio_first_source'), 'earlier-campaign');
});

test('ordinary Studio visits stay outside the promo counters', () => {
  const result = track(`https://dressupsesh.studio/studio.html?source=${code}`, code);
  assert.equal(result.payloads[0].code, 'direct');
});

test('a text account can be attributed while existing-account sign-in sends no signup metadata', async () => {
  const calls = [];
  const client = { auth: { signInWithOtp: async input => { calls.push(input); return {}; } } };
  const opts = { client, signupData: { studio_promo_source: code } };
  await createPhoneAuth(opts).send('2065550123', false);
  await createPhoneAuth(opts).send('2065550123', true);
  assert.equal(calls[0].options.shouldCreateUser, false);
  assert.equal(calls[0].options.data, undefined);
  assert.deepEqual(calls[1].options.data, { studio_promo_source: code });
});

test('owner promo report displays its conversions and copies the Studio link', async () => {
  const { window, document } = parseHTML(ui('studio-backroom.html'));
  const calls = [];
  const clipboard = [];
  window.DRESSUP_SUPABASE = { rpc: async name => {
    calls.push(name);
    return { data: name === 'studio_admin_promo_report'
      ? { campaigns: [{ code, label: 'TikTok test', browsers: 10, accounts: 3, verified: 2, first_copy: 1, paid: 0 }] }
      : { as_of: '2026-12-30T23:00:00Z', campaigns: [] } };
  } };
  vm.runInNewContext(ui('studio-backroom-campaigns.js'), {
    window, document, URL, Event: window.Event,
    navigator: { clipboard: { writeText: async value => clipboard.push(value) } },
  });
  const location = { hash: '' };
  const history = { replaceState: (_state, _title, hash) => { location.hash = hash; } };
  vm.runInNewContext(ui('studio-backroom-modules.js'), {
    window, document, location, history, CustomEvent: window.CustomEvent,
  });
  const promoTab = document.getElementById('finance-module-tab-promo');
  const promoPane = document.getElementById('finance-module-promo');
  const betaPane = document.getElementById('beta-pane');
  const report = document.getElementById('studio-promo-report-rows');
  assert.ok(promoPane.contains(report));
  assert.ok(!betaPane.contains(report));
  const shortcut = betaPane.querySelector('a[href="#finance/promo"]');
  assert.ok(shortcut);
  assert.equal(promoPane.hidden, true);
  document.getElementById('beta-tab').click();
  promoTab.click();
  assert.deepEqual(calls, []);
  assert.equal(promoPane.hidden, false);
  window.DRESSUP_STUDIO_ADMIN = true;
  window.dispatchEvent(new window.Event('studio:admin-ready'));
  await tick();
  assert.deepEqual(calls, ['studio_admin_promo_report']);
  document.getElementById('beta-tab').click();
  await tick();
  assert.deepEqual(calls, ['studio_admin_promo_report', 'studio_admin_campaign_report']);
  document.getElementById('finance-module-tab-overview').click();
  assert.equal(promoPane.hidden, true);
  location.hash = shortcut.getAttribute('href');
  window.dispatchEvent(new window.Event('hashchange'));
  await tick();
  assert.equal(promoPane.hidden, false);
  assert.equal(calls.at(-1), 'studio_admin_promo_report');
  assert.deepEqual(Array.from(report.querySelectorAll('td'), cell => cell.textContent), ['10', '3', '2', '1', '0']);
  report.querySelector('button').click();
  await tick();
  assert.deepEqual(clipboard, [`https://dressupsesh.studio/studio.html?promo=1&source=${code}`]);
  window.DRESSUP_STUDIO_ADMIN = false;
  window.dispatchEvent(new window.Event('studio:admin-locked'));
  assert.equal(report.children.length, 0);
});

function openLegacyBeta(path, { signedIn = false, profileSaved = true, authClientAvailable = true } = {}) {
  const { window, document } = parseHTML(ui('beta/index.html'));
  const redirects = [];
  const calls = [];
  const location = new URL(path, 'https://dressupsesh.studio');
  window.location = {
    origin: location.origin,
    search: location.search,
    replace: url => redirects.push(url),
  };
  const session = signedIn ? { access_token: 'fixture-session' } : null;
  window.DRESSUP_CONFIG = { supabaseUrl: 'https://example.invalid', supabasePublishableKey: 'fixture-key' };
  const supabase = { createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: callback => callback('SIGNED_IN', session),
    },
  }) };
  if (authClientAvailable) window.supabase = supabase;
  vm.runInNewContext(ui('beta/beta.js'), {
    window, document, URL, URLSearchParams,
    fetch: async (url, options) => { calls.push({ url, body: JSON.parse(options.body) }); return { ok: profileSaved }; },
  });
  return { redirects, calls, status: () => document.getElementById('legacy-beta-status').textContent };
}

test('retired Beta links open Studio signup and keep their existing campaign source', () => {
  const direct = openLegacyBeta('/beta/', { authClientAvailable: false });
  assert.deepEqual(direct.redirects, ['https://dressupsesh.studio/studio.html?intent=signup']);
  assert.deepEqual(direct.calls, []);
  const tracked = openLegacyBeta('/beta/?ref=Vintage_Sellers');
  assert.deepEqual(tracked.redirects, ['https://dressupsesh.studio/studio.html?intent=signup&source=vintage_sellers']);
  const promo = openLegacyBeta('/beta/?source=promo-tiktok-20261230&promo=1&next=https://example.invalid');
  assert.deepEqual(promo.redirects, ['https://dressupsesh.studio/studio.html?intent=signup']);
});

test('older Beta verification still saves the existing profile exactly once', async () => {
  const handoff = '2b46e5c2-62cb-4d58-8cdf-fc24f6458481';
  const result = openLegacyBeta(`/beta/?handoff=${handoff}`, { signedIn: true });
  await tick();
  assert.deepEqual(result.calls, [{ url: 'https://example.invalid/functions/v1/save-beta-profile', body: { handoff } }]);
  assert.deepEqual(result.redirects, ['/?beta=welcome']);
});

test('failed Beta verification leaves a recovery message and the Studio link', async () => {
  const result = openLegacyBeta('/beta/?handoff=2b46e5c2-62cb-4d58-8cdf-fc24f6458481', { signedIn: true, profileSaved: false });
  await tick();
  assert.deepEqual(result.redirects, []);
  assert.match(result.status(), /Sign in to Studio/);
});

for (const [page, script] of [
  ['beta-survey.html', 'beta-survey.js'],
  ['beta/survey/index.html', 'beta/survey/beta-survey.js'],
]) {
  test(`${page} opens the Studio plans after recording the feedback decision`, async () => {
    const { window, document } = parseHTML(ui(page));
    const navigations = [];
    const actions = [];
    window.location = { assign: url => navigations.push(url) };
    window.DRESSUP_CONFIG = { supabaseUrl: 'https://example.invalid', supabasePublishableKey: 'fixture-key' };
    window.supabase = { createClient: () => ({
      auth: { getSession: async () => ({ data: { session: { access_token: 'fixture-session' } } }) },
    }) };
    vm.runInNewContext(ui(script), {
      window, document,
      fetch: async (_url, options) => {
        if (options.body) actions.push(JSON.parse(options.body).action);
        return { ok: true, json: async () => ({ status: { feedback_available: true, survey_state: 'submitted' } }) };
      },
    });

    await tick();
    assert.equal(document.getElementById('decision-card').hidden, false);
    document.getElementById('continue-beta').click();
    await tick();
    assert.deepEqual(actions, ['continue']);
    assert.deepEqual(navigations, ['/?view=landing#plans']);
  });
}
