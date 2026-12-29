/* Sign-in safety shared by the therapist pages and the client journal.

   CypressIdle: signs the person out after 15 minutes without a touch, click
   or key press on any open page of that sign-in, including time the browser
   was closed. While a launched session is running, hold(60) allows an hour.

   CypressSecondStep: the therapist's six-digit authenticator code. The
   database enforces it too (db/add-account-safety.sql). */
(function (global) {
  'use strict';

  const MIN = 60000, LIMIT = 15 * MIN, WARN = 1 * MIN;
  let opts = null, lastWrite = 0, bar = null, ending = false;

  const read = k => Number(localStorage.getItem(opts.key + ':' + k)) || 0;
  const write = (k, v) => localStorage.setItem(opts.key + ':' + k, String(v));

  // When this sign-in happened, so an old timestamp can't end a fresh one
  function signedInAt(session) {
    try {
      const body = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return Math.max(0, ...(JSON.parse(atob(body)).amr || []).map(a => (a.timestamp || 0) * 1000));
    } catch (e) { return 0; }
  }

  function deadline(session) {
    return Math.max(read('active') + LIMIT, signedInAt(session) + LIMIT, read('hold'));
  }

  function touch() {
    const now = Date.now();
    if (ending || now - lastWrite < 5000) return;
    // Waking a device must not extend a sign-in that has already run out
    if (now > Math.max(read('active') + LIMIT, read('hold'))) { check(); return; }
    lastWrite = now;
    write('active', now);
    if (bar) { bar.remove(); bar = null; }
  }

  function showWarning() {
    if (bar) return;
    bar = document.createElement('div');
    bar.setAttribute('role', 'alert');
    bar.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483000;' +
      'background:#1a2b1c;color:#fff;font:15px/1.4 "DM Sans",sans-serif;padding:14px 20px;border-radius:12px;' +
      'box-shadow:0 8px 30px rgba(0,0,0,.3);max-width:90vw;text-align:center;';
    bar.textContent = "You'll be signed out in a minute for privacy. Tap anywhere to stay signed in.";
    document.body.appendChild(bar);
  }

  async function expire() {
    if (ending) return;
    ending = true;
    try { if (opts.beforeSignOut) await opts.beforeSignOut(); } catch (e) { console.error('before sign-out:', e); }
    await signOut(opts.db, opts.key);
  }

  // This device only, and certain even with no connection
  async function signOut(db, key) {
    try { await db.auth.signOut({ scope: 'local' }); } catch (e) { console.error('sign-out:', e); }
    localStorage.removeItem(key);
    localStorage.removeItem(key + ':active');
    localStorage.removeItem(key + ':hold');
    location.reload();
  }

  async function check() {
    if (ending) return false;
    const { data: { session } } = await opts.db.auth.getSession();
    if (!session) { if (bar) { bar.remove(); bar = null; } return true; }
    const left = deadline(session) - Date.now();
    if (left <= 0) { await expire(); return false; }
    if (left <= WARN) showWarning();
    else if (bar) { bar.remove(); bar = null; }
    return true;
  }

  global.CypressIdle = {
    /* Resolves true if the sign-in is still good. Call before showing data. */
    async start(o) {
      if (opts) return check();
      opts = o;
      // First visit since this was added: start the clock now
      if (!read('active')) write('active', Date.now());
      if (!(await check())) return false;
      write('active', Date.now());
      ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(e =>
        document.addEventListener(e, touch, { passive: true, capture: true }));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      setInterval(check, 10000);
      return true;
    },
    hold(minutes) { if (opts) write('hold', Date.now() + minutes * MIN); },
    release() { if (opts && read('hold')) { write('hold', 0); write('active', Date.now()); } },
    signOut,
  };

  global.CypressSecondStep = {
    /* 'ok', 'needs_code', 'needs_setup', 'not_therapist' or 'error' */
    async status(db) {
      const { data, error } = await db.rpc('therapist_status');
      if (error) { console.error('therapist_status:', error); return 'error'; }
      return data;
    },
    /* Starts setup: { id, qr, secret } */
    async enroll(db) {
      const { data: list, error: listErr } = await db.auth.mfa.listFactors();
      if (listErr) throw listErr;
      // Clear setups that were started and never finished
      for (const f of list.all.filter(f => f.status === 'unverified')) {
        await db.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await db.auth.mfa.enroll({
        factorType: 'totp', issuer: 'Cypress Mind', friendlyName: 'Cypress Mind',
      });
      if (error) throw error;
      return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
    },
    /* Checks a code. Without an id, uses the authenticator already set up. */
    async verify(db, code, factorId) {
      if (!factorId) {
        const { data, error } = await db.auth.mfa.listFactors();
        if (error) throw error;
        factorId = data.totp[0]?.id;
      }
      const { error } = await db.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) throw error;
    },
  };
})(window);
