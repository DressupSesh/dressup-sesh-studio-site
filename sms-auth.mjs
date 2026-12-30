export function normalizePhone(value) {
  const raw = String(value).trim();
  if (!/^[+\d\s().-]+$/.test(raw)) throw new Error('Enter a valid mobile number.');
  const digits = raw.replace(/\D/g, '');
  const phone = raw.startsWith('+') ? '+' + digits : digits.length === 10 ? '+1' + digits : digits.length === 11 && digits[0] === '1' ? '+' + digits : '';
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error('Enter your mobile number with its country code, such as +1.');
  return phone;
}
export function createPhoneAuth({ client, captcha, linking = false, signupData, now = Date.now }) {
  let pending = null, nextSend = 0, busy = false;
  return {
    remaining: () => Math.max(0, Math.ceil((nextSend - now()) / 1000)),
    async send(value, createAccount = false) {
      if (busy) throw new Error('Please wait for the current request.');
      if (now() < nextSend) throw new Error('Wait a moment before requesting another code.');
      const phone = normalizePhone(value);
      const captchaToken = captcha?.getToken();
      if (!linking && captcha?.enabled && !captchaToken) throw new Error('Complete the security check first.');
      busy = true;
      try {
        let userId = null;
        if (linking) {
          const { data, error } = await client.auth.getUser();
          if (error || !data.user) throw new Error('Sign in with your existing account before linking a number.');
          userId = data.user.id;
        }
        const result = linking
          ? await client.auth.updateUser({ phone })
          : await client.auth.signInWithOtp({ phone, options: {
              shouldCreateUser: createAccount,
              captchaToken,
              ...(createAccount && signupData ? { data: signupData } : {}),
            } });
        if (result.error) throw result.error;
        pending = { phone, userId };
        nextSend = now() + 60_000;
        return phone;
      } finally { busy = false; captcha?.reset(); }
    },
    async verify(value) {
      if (busy) thr…748 tokens truncated… q('[data-code]').value = ''; q('[data-code]').focus();
      status(`Code sent to ${phone}. Enter it here to continue.`);
      clearInterval(interval);
      interval = setInterval(() => { const remaining = c.remaining(); q('[data-send-button]').disabled = remaining > 0; q('[data-send-button]').textContent = remaining ? `Resend in ${remaining}s` : 'Send another code'; if (!remaining) clearInterval(interval); }, 1000);
    } catch (error) { status(error.message); q('[data-send-button]').disabled = false; }
  });
  q('[data-verify]').addEventListener('submit', async event => {
    event.preventDefault(); q('[data-verify-button]').disabled = true;
    try {
      await (await getController()).verify(q('[data-code]').value);
      clearInterval(interval); q('[data-code]').value = ''; q('[data-verify]').hidden = true;
      q('[data-send-button]').disabled = false; q('[data-send-button]').textContent = linking ? 'Text me a linking code' : 'Text me a code';
      status(linking ? 'Text login is linked to this account.' : 'Signed in. Continuing your item…');
      await onSuccess();
    } catch (error) { status(error.message); }
    finally { q('[data-verify-button]').disabled = false; }
  });
}
