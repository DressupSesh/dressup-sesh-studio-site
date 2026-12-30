import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

function mount() {
  const { window, document } = parseHTML(fs.readFileSync(new URL('../../studio-backroom.html', import.meta.url), 'utf8'));
  const calls = [];
  const requests = [];
  window.DRESSUP_SUPABASE = { rpc: name => {
    calls.push(name);
    return new Promise(resolve => { requests.push(resolve); });
  } };
  vm.runInNewContext(fs.readFileSync(new URL('../../studio-backroom-onboarding.js', import.meta.url), 'utf8'), {
    window, document, Event: window.Event, Intl, Date,
  });
  return {
    window, document, calls, requests,
    event: name => window.dispatchEvent(new window.Event(name)),
    cell: (kind, period) => document.querySelector(`[data-email-kind="${kind}"] [data-period="${period}"]`),
  };
}

const fixture = {
  as_of: '2026-12-28T22:30:00Z',
  reminders: {
    verify_24h: { today: 2, last_7_days: 4, total: 9 },
    first_listing_48h: { today: 0, last_7_days: 2, total: 2 },
  },
};
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('Back Room displays owner-only reminder counts including real zeroes', async () => {
  const app = mount();
  assert.equal(app.calls.length, 0);
  app.window.DRESSUP_STUDIO_ADMIN = true;
  app.event('studio:admin-ready');
  assert.deepEqual(app.calls, ['studio_admin_onboarding_email_report']);
  app.requests[0]({ data: fixture });
  await tick();
  assert.equal(app.cell('verify_24h', 'total').textContent, '9');
  assert.equal(app.cell('first_listing_48h', 'today').textContent, '0');
  assert.equal(app.document.getElementById('onboarding-email-data').hidden, false);
});

test('Back Room discards a response that arrives after owner sign-out', async () => {
  const app = mount();
  app.window.DRESSUP_STUDIO_ADMIN = true;
  app.event('studio:admin-ready');
  app.window.DRESSUP_STUDIO_ADMIN = false;
  app.event('studio:admin-locked');
  app.requests[0]({ data: fixture });
  await tick();
  assert.equal(app.document.getElementById('onboarding-email-data').hidden, true);
  assert.equal(app.cell('verify_24h', 'total').textContent, '');
});

test('Back Room hides counts when the owner session is rejected', async () => {
  const app = mount();
  let denied = false;
  app.window.addEventListener('studio:admin-denied', () => { denied = true; });
  app.window.DRESSUP_STUDIO_ADMIN = true;
  app.event('studio:admin-ready');
  app.requests[0]({ error: { code: '42501' } });
  await tick();
  assert.equal(denied, true);
  assert.equal(app.document.getElementById('onboarding-email-data').hidden, true);
});
