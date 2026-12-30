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
  document.getElementById('beta-tab').click();
  assert.deepEqual(calls, []);
  window.DRESSUP_STUDIO_ADMIN = true;
  document.getElementById('beta-tab').click();
  await tick();
  const report = document.getElementById('studio-promo-report-rows');
  assert.deepEqual(Array.from(report.querySelectorAll('td'), cell => cell.textContent), ['10', '3', '2', '1', '0']);
  report.querySelector('button').click();
  await tick();
  assert.deepEqual(clipboard, [`https://dressupsesh.studio/studio.html?promo=1&source=${code}`]);
  window.DRESSUP_STUDIO_ADMIN = false;
  window.dispatchEvent(new window.Event('studio:admin-locked'));
  assert.equal(report.children.length, 0);
});
