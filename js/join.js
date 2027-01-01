// SenseAble Phonics — plan signup / waitlist page.
// If payments are turned on (Stripe keys set), it makes an account and opens Stripe Checkout.
// Until then, it saves the family on the waitlist in D1.
import { $ } from './kit.js';

const params = new URLSearchParams(location.search);
const state = { plan: params.get('plan') === 'annual' ? 'annual' : 'monthly', payments: false, user: null, busy: false };

const planMonthly = $('#planMonthly');
const planAnnual = $('#planAnnual');
const errBox = $('#joinError');
const okBox = $('#joinOk');
const form = $('#joinForm');
const passWrap = $('#passWrap');
const passInput = $('#jPass');
const nameInput = $('#jName');
const emailInput = $('#jEmail');
const submitBtn = $('#joinSubmit');
const helpText = $('#joinHelp');
const signedIn = $('#signedIn');
const signedInText = $('#signedInText');
const payBtn = $('#payBtn');
const doneBox = $('#doneBox');
const doneText = $('#doneText');
const lead = $('#joinLead');

function showErr(msg) { errBox.textContent = msg; errBox.classList.add('show'); }
function clearErr() { errBox.textContent = ''; errBox.classList.remove('show'); }
function showOk(msg) { okBox.textContent = msg; okBox.classList.add('show'); }

async function api(path, options = {}) {
  const res = await fetch('/api/' + path, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch (e) { /* empty body */ }
  return { ok: res.ok, status: res.status, data };
}

function readPlan() {
  state.plan = planAnnual.checked ? 'annual' : 'monthly';
}

function render() {
  readPlan();
  const payMode = state.payments;
  passWrap.hidden = !(payMode && !state.user);

  if (payMode && state.user) {
    form.hidden = true;
    signedIn.hidden = false;
    const active = state.user.planStatus === 'active';
    const planName = state.plan === 'annual' ? 'Annual' : 'Monthly';
    if (active) {
      signedInText.textContent = `You are signed in as ${state.user.email}. Your ${state.user.plan === 'annual' ? 'annual' : 'monthly'} plan is already active.`;
      payBtn.hidden = true;
    } else {
      signedInText.textContent = `You are signed in as ${state.user.email}. Choose ${planName.toLowerCase()} and pay on Stripe's secure page.`;
      payBtn.hidden = false;
      payBtn.textContent = state.plan === 'annual' ? 'Continue to pay $71.88 a year' : 'Continue to pay $9.98 a month';
    }
  } else {
    signedIn.hidden = true;
    form.hidden = false;
    submitBtn.textContent = payMode
      ? (state.plan === 'annual' ? 'Continue to pay $71.88 a year' : 'Continue to pay $9.98 a month')
      : 'Join the waitlist';
    helpText.innerHTML = payMode
      ? 'We make your account first, then you pay on Stripe\'s secure page. Cancel any time. 30-day money-back promise.'
      : 'No payment now. We only use your email to tell you when paid plans open. You can <a href="/member#signup">make a free account</a> today and play every game.';
    lead.textContent = payMode
      ? 'Pick the plan you want. Make your account, then pay on Stripe\'s secure page.'
      : 'Pick the plan you want. Join the waitlist and we will email you as soon as paid signups open.';
  }
}

async function startCheckout() {
  if (state.busy) return;
  state.busy = true;
  clearErr();
  submitBtn.disabled = true;
  payBtn.disabled = true;
  try {
    const res = await api('checkout', { method: 'POST', body: JSON.stringify({ plan: state.plan }) });
    if (res.ok && res.data.url) {
      window.location.assign(res.data.url);
      return;
    }
    showErr(res.data.error || 'Could not open the payment page. Please try again.');
  } catch (e) {
    showErr('Could not reach the server. Check your connection and try again.');
  }
  state.busy = false;
  submitBtn.disabled = false;
  payBtn.disabled = false;
}

function finishWaitlist(name, email) {
  const planWord = state.plan === 'annual' ? 'annual' : 'monthly';
  form.hidden = true;
  doneBox.hidden = false;
  okBox.classList.remove('show');
  const first = name ? name.split(' ')[0] + ', you' : 'You';
  doneText.innerHTML = `🎉 ${first} are on the waitlist for the <b>${planWord} plan</b>. We will email <b>${email.replace(/</g, '&lt;')}</b> as soon as paid signups open.`;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.busy) return;
  clearErr();
  okBox.classList.remove('show');
  const name = nameInput.value.trim();
  const email = emailInput.value.trim().toLowerCase();
  const password = passInput.value;
  if (!state.payments) {
    if (!name) return showErr('Please enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showErr('Please enter a valid email address.');
    state.busy = true;
    submitBtn.disabled = true;
    try {
      const res = await api('waitlist', { method: 'POST', body: JSON.stringify({ name, email, plan: state.plan }) });
      if (!res.ok) showErr(res.data.error || 'Something went wrong. Please try again.');
      else finishWaitlist(name, email);
    } catch (err) {
      showErr('Could not reach the server. Check your connection and try again.');
    }
    state.busy = false;
    submitBtn.disabled = false;
    return;
  }

  // Payments on: create account (or sign in if it exists), then open Stripe Checkout.
  if (!name) return showErr('Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showErr('Please enter a valid email address.');
  if (password.length < 8) return showErr('Your password needs at least 8 characters.');
  state.busy = true;
  submitBtn.disabled = true;
  try {
    let res = await api('signup', { method: 'POST', body: JSON.stringify({ name, email, password }) });
    if (res.status === 409) {
      res = await api('login', { method: 'POST', body: JSON.stringify({ email, password }) });
      if (!res.ok) {
        state.busy = false;
        submitBtn.disabled = false;
        return showErr('An account already exists for this email. Check your password, or sign in on the member page first.');
      }
    }
    if (!res.ok) {
      state.busy = false;
      submitBtn.disabled = false;
      return showErr(res.data.error || 'Could not make your account. Please try again.');
    }
    state.user = res.data.user;
    state.busy = false;
    await startCheckout();
  } catch (err) {
    state.busy = false;
    submitBtn.disabled = false;
    showErr('Could not reach the server. Check your connection and try again.');
  }
});

payBtn.addEventListener('click', startCheckout);
planMonthly.addEventListener('change', render);
planAnnual.addEventListener('change', render);

(async function init() {
  if (params.get('billing') === 'cancel') showOk('Payment was cancelled. Nothing was charged. You can try again when you are ready.');
  try {
    const results = await Promise.all([api('billing'), api('check')]);
    state.payments = Boolean(results[0].ok && results[0].data.payments);
    // Ask /api/check first, so a signed-out visit logs no failed request.
    if (results[1].ok && results[1].data.signedIn) {
      const me = await api('me');
      if (me.ok && me.data.user) state.user = me.data.user;
    }
  } catch (e) { /* stay in waitlist mode */ }
  if (state.payments && state.user && params.get('billing') === 'success') {
    showOk('Thank you! Your payment went through. Your plan can take a few seconds to show on your member page.');
  }
  render();
})();
