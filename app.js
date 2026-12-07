'use strict';

const SUPA = 'https://wzntzpqnxgckuoortmze.supabase.co';
const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind6bnR6cHFueGdja3Vvb3J0bXplIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNzEyMzgsImV4cCI6MjExMTg0NzIzOH0.IxDOyexmmUje_a6-Ri1pSzDpse2ZeWIBk-1kAPIhthc';

const app = document.getElementById('app');
const state = { phase: 'check', pin: '', data: null, error: null, busy: false, photos: {}, notes: {}, install: null };

const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (character) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
));
const num = (value) => Number(value || 0).toLocaleString('en-US');
const when = (iso) => iso
  ? new Date(iso).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' })
  : 'مش متسجل';
const day = (iso) => iso
  ? new Date(iso).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' })
  : 'مش متسجل';

const ERRORS = {
  wrong_pin: 'الرمز غلط. جرّب تاني.',
  wrong_code: 'كود التفعيل غلط.',
  not_authorized: 'مش مسموح.',
  locked: 'الرمز اتقفل مؤقتًا بعد محاولات غلط كتير. استنى نص ساعة وجرّب تاني.',
  pin_must_be_6_to_8_digits: 'الرمز لازم من ٦ لـ ٨ أرقام.',
  already_active: 'اللوحة متفعلة بالفعل. اكتب رمزك.',
  not_configured: 'اللوحة مش متظبطة على السيرفر.',
  offline: 'مفيش اتصال بالسيرفر. اتأكد من النت وجرّب تاني.',
};

const GUIDE_STATUS = {
  approved: ['معتمد', 'ok'], pending: ['مستني موافقة', 'wait'],
  rejected: ['مرفوض', 'bad'], suspended: ['موقوف', 'bad'],
};
const BOOKING_STATUS = {
  requested: ['طلب جديد', 'wait'], accepted: ['اتقبل', 'ok'],
  declined: ['اترفض', 'bad'], completed: ['خلص', 'ok'], cancelled: ['اتلغى', 'bad'],
};
const COMPLAINT_STATUS = {
  new: ['جديدة', 'wait'], open: ['مفتوحة', 'wait'], in_progress: ['تحت المتابعة', 'wait'],
  resolved: ['اتحلت', 'ok'], closed: ['مقفولة', 'ok'], rejected: ['مرفوضة', 'bad'],
};
const COMPLAINT_KIND = { guide: 'شكوى على مرشد', app: 'شكوى على التطبيق', booking: 'شكوى على حجز', other: 'شكوى' };

const OTHER_APPS = [
  { name: 'مرشد مصر', detail: 'التطبيق المفتوح فوق. نسخة الأندرويد على itch.io، ومراجعة على APKPure من ٣ ديسمبر.', value: 'شغال' },
  { name: 'الكراسة (Lampo Note)', detail: 'منشورة على itch.io، وباقي المتاجر لسه.', value: 'منشور' },
  { name: 'المعرب (ARABIFY)', detail: 'نسخة المعاينة الرابعة، لسه مش على متجر.', value: 'قيد الشغل' },
  { name: 'ميلوديا', detail: 'اتعاد بناؤها من الأول بعد الملاحظات.', value: 'قيد الشغل' },
  { name: 'مذاكرة (Mozakra)', detail: 'متعمل ومتجرّب على المحاكي، لسه مش على متجر.', value: 'قيد الشغل' },
];

async function rpc(name, body) {
  let response;
  try {
    response = await fetch(`${SUPA}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (problem) {
    throw new Error('offline');
  }
  const text = await response.text();
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch (problem) { payload = null; }
  if (!response.ok) throw new Error((payload && payload.message) || 'offline');
  return payload;
}

const chip = (text, tone) => `<span class="chip chip-${tone}">${esc(text)}</span>`;

function viewCheck() {
  return `<section class="gate"><h1>لوحة أوميجا</h1><p class="muted">بيتأكد من حالة اللوحة…</p></section>`;
}

function viewActivate() {
  return `<section class="gate">
    <h1>فعّل اللوحة</h1>
    <p class="muted">اكتب كود التفعيل اللي وصلك في الواتساب، واختار رمز دخول من ٦ لـ ٨ أرقام هتستخدمه بعد كده كل مرة.</p>
    <div class="field"><label for="code">كود التفعيل</label>
      <input id="code" class="input input-code" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX"></div>
    <div class="field"><label for="pin">رمز الدخول الجديد</label>
      <input id="pin" class="input input-pin" dir="ltr" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8" placeholder="••••••"></div>
    <button class="btn btn-primary btn-block" data-action="activate" ${state.busy ? 'disabled' : ''}>${state.busy ? 'بيتحقق…' : 'فعّل وافتح'}</button>
    ${state.error ? `<p class="error">${esc(state.error)}</p>` : ''}
    <p class="small">الكود ده بيشتغل مرة واحدة بس، وبيبقى ملغي بعد ما تفعّل. الرمز بيتحفظ مشفّر على السيرفر ومش بيتسجل على الجهاز.</p>
  </section>`;
}

function viewLogin() {
  return `<section class="gate">
    <h1>لوحة أوميجا</h1>
    <p class="muted">اكتب رمز اللوحة عشان تشوف المرشدين والحجوزات والشكاوي.</p>
    <div class="field"><label for="pin">رمز الدخول</label>
      <input id="pin" class="input input-pin" dir="ltr" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="••••••"></div>
    <button class="btn btn-primary btn-block" data-action="login" ${state.busy ? 'disabled' : ''}>${state.busy ? 'بيتحقق…' : 'دخول'}</button>
    ${state.error ? `<p class="error">${esc(state.error)}</p>` : ''}
    <p class="small">الرمز مش بيتسجل على الجهاز، وبيتكتب كل مرة. لو نسيته، اطلب من وكيلك يصفّره.</p>
  </section>`;
}

function guideCard(guide) {
  const status = GUIDE_STATUS[guide.status] || [guide.status, 'wait'];
  const photo = state.photos[guide.id];
  const note = state.notes[guide.id];
  return `<article class="card">
    <div class="card-head"><span class="card-name">${esc(guide.name)}</span>${chip(status[0], status[1])}</div>
    <p class="line">المدينة: ${esc(guide.city)}</p>
    <p class="line">السعر: ${num(guide.price_per_day)} جنيه في اليوم</p>
    <p class="line">رقم الرخصة: <bdi>${esc(guide.license_no || 'مش متسجل')}</bdi></p>
    <p class="line">الهاتف: <bdi>${esc(guide.phone || 'مش متسجل')}</bdi></p>
    <p class="line">سجل في ${day(guide.created_at)}</p>
    <div class="chips">
      ${guide.identity_checked ? chip('الهوية متأكد منها', 'ok') : chip('الهوية لسه متأكدش منها', 'wait')}
      ${guide.license_checked ? chip('الرخصة متأكد منها', 'ok') : chip('الرخصة لسه متأكدش منها', 'wait')}
    </div>
    <p class="line">${guide.verified_at ? `اتأكد منه ${day(guide.verified_at)}` : 'مفيش مراجعة متسجلة'}</p>
    <div class="photo">
      ${photo ? `<figure><img src="${esc(photo)}" alt="صورة رخصة ${esc(guide.name)}"><figcaption class="small">صورة الرخصة اللي المرشد بعتها.</figcaption></figure>`
        : `<button class="btn" data-action="photo" data-id="${esc(guide.id)}">${state.busy ? 'بيحمّل…' : 'شوف صورة الرخصة'}</button>`}
      ${note ? `<p class="small">${esc(note)}</p>` : ''}
    </div>
  </article>`;
}

function bookingCard(booking) {
  const status = BOOKING_STATUS[booking.status] || [booking.status, 'wait'];
  return `<article class="card">
    <div class="card-head"><span class="card-name">${esc(booking.tourist_name)}</span>${chip(status[0], status[1])}</div>
    <p class="line">المرشد: <bdi>${esc(booking.guide_name || 'مش معروف')}</bdi></p>
    <p class="line">المدينة: ${esc(booking.city || 'مش محددة')}</p>
    <p class="line">يبدأ ${day(booking.start_date)}، ولمدة ${num(booking.days)} يوم، لـ ${num(booking.people)} فرد</p>
    <p class="line">السعر المتفق عليه: ${num(booking.agreed_price)} جنيه، دفع كاش</p>
    <p class="line">تواصل السايح: <bdi>${esc(booking.tourist_contact)}</bdi></p>
    <p class="line">الطلب وصل ${when(booking.created_at)}</p>
    ${booking.notes ? `<p class="small" dir="auto">ملاحظات: ${esc(booking.notes)}</p>` : ''}
  </article>`;
}

function complaintCard(complaint) {
  const status = COMPLAINT_STATUS[complaint.status] || [complaint.status, 'wait'];
  return `<article class="card">
    <div class="card-head"><span class="card-name">${esc(COMPLAINT_KIND[complaint.kind] || 'شكوى')}</span>${chip(status[0], status[1])}</div>
    <p class="body-text" dir="auto">${esc(complaint.body)}</p>
    <p class="line">من ${esc(complaint.from_name || 'مش معروف')}${complaint.from_kind === 'guide' ? ' (مرشد)' : complaint.from_kind === 'tourist' ? ' (سايح)' : ''}</p>
    ${complaint.guide_name ? `<p class="line">عن المرشد: ${esc(complaint.guide_name)}</p>` : ''}
    <p class="line">وصلت ${when(complaint.created_at)}</p>
  </article>`;
}

function viewReady() {
  const data = state.data;
  const guides = data.guides || [];
  const bookings = data.bookings || [];
  const complaints = data.complaints || [];
  const waiting = guides.filter((guide) => guide.status === 'pending' || !guide.identity_checked);
  const open = complaints.filter((item) => !['resolved', 'closed', 'rejected'].includes(item.status));
  const testRows = [].concat(guides.map((g) => g.name), bookings.map((b) => b.tourist_name), complaints.map((c) => c.from_name || ''))
    .filter((name) => String(name).indexOf('CITEST') === 0).length;
  const install = state.install
    ? `<div class="install"><p>تقدر تضيفها أيقونة على الشاشة الرئيسية.</p><button class="btn" data-action="install">أضف للتطبيق</button></div>`
    : '';
  return `
  <header class="bar">
    <div class="bar-title">لوحة أوميجا</div>
    <div class="bar-actions">
      <button class="btn btn-ghost" data-action="refresh" ${state.busy ? 'disabled' : ''}>${state.busy ? 'بيحدّث…' : 'تحديث'}</button>
      <button class="btn btn-ghost" data-action="logout">خروج</button>
    </div>
  </header>
  <p class="stamp">آخر قراءة ${when(data.now)}</p>
  ${state.error ? `<p class="error">${esc(state.error)}</p>` : ''}
  ${install}
  <section class="stats">
    <div class="stat"><b>${num(guides.length)}</b><span>مرشدين مسجلين</span></div>
    <div class="stat"><b>${num(waiting.length)}</b><span>مستنيين مراجعة</span></div>
    <div class="stat"><b>${num(bookings.length)}</b><span>حجوزات</span></div>
    <div class="stat"><b>${num(open.length)}</b><span>شكاوي مفتوحة</span></div>
  </section>
  ${testRows ? `<div class="note-box"><b>اللي ظاهر دلوقتي بيانات اختبار</b>كل الصفوف اللي تحت جاية من اختبارات التطبيق نفسه (أسماءها بتبدأ بـ CITEST). يعني مفيش مرشد ولا حجز ولا شكوى حقيقية في القاعدة لسه.</div>` : ''}
  <h2>مرشد مصر</h2>
  <h3>المرشدين</h3>
  ${guides.length ? `<div class="list">${guides.map(guideCard).join('')}</div>` : '<p class="muted">مفيش ولا مرشد مسجل في القاعدة.</p>'}
  <h3>الحجوزات</h3>
  ${bookings.length ? `<div class="list">${bookings.map(bookingCard).join('')}</div>` : '<p class="muted">مفيش حجوزات لسه.</p>'}
  <h3>الشكاوي</h3>
  ${complaints.length ? `<div class="list">${complaints.map(complaintCard).join('')}</div>` : '<p class="muted">مفيش شكاوي. جدول الشكاوي موجود في القاعدة وفاضي.</p>'}
  <h2>حالة باقي التطبيقات</h2>
  <div class="rows">${OTHER_APPS.map((item) => `<div class="row"><div class="row-main"><div class="row-name">${esc(item.name)}</div><div class="row-detail">${esc(item.detail)}</div></div><div class="row-value">${esc(item.value)}</div></div>`).join('')}</div>
  <p class="small">حالة باقي التطبيقات من سجل الشغل، آخر تحديث ٤ ديسمبر ٢٠٢٦. مش بتتحدث لوحدها.</p>
  <h2>أرقام التطبيق</h2>
  <dl class="facts">
    <div class="fact"><dt>أجهزة فتحت التطبيق</dt><dd>${num(data.installs)}</dd></div>
    <div class="fact"><dt>منهم في آخر ٧ أيام</dt><dd>${num(data.installs_7d)}</dd></div>
  </dl>
  <p class="foot">البيانات دي من قاعدة مرشد مصر لحظة ما فتحت التطبيق. مفيش حاجة بتتعدل من هنا: قبول المرشد والرد على الشكاوي لسه مش مفعّلين.</p>`;
}

function render() {
  if (state.phase === 'ready' && state.data) app.innerHTML = viewReady();
  else if (state.phase === 'activate') app.innerHTML = viewActivate();
  else if (state.phase === 'login') app.innerHTML = viewLogin();
  else app.innerHTML = viewCheck();
}

async function load(pin) {
  const data = await rpc('dash_overview', { p_pin: pin });
  state.data = data;
  state.pin = pin;
  state.phase = 'ready';
  state.error = null;
  render();
}

async function boot() {
  state.phase = 'check';
  render();
  try {
    await rpc('dash_overview', { p_pin: '' });
    state.phase = 'login';
  } catch (problem) {
    state.phase = problem.message === 'not_configured' ? 'activate' : 'login';
  }
  render();
}

async function submitLogin() {
  const input = document.getElementById('pin');
  const pin = (input && input.value || '').trim();
  if (pin.length < 6) { state.error = ERRORS.pin_must_be_6_to_8_digits; render(); return; }
  state.busy = true; state.error = null; render();
  try {
    await rpc('dash_gate', { p_token: '', p_pin: pin });
    await load(pin);
  } catch (problem) {
    state.error = ERRORS[problem.message] || 'مش عارف أدخل. جرّب تاني.';
    state.phase = 'login';
  }
  state.busy = false;
  render();
}

async function submitActivate() {
  const codeInput = document.getElementById('code');
  const pinInput = document.getElementById('pin');
  const code = (codeInput && codeInput.value || '').trim();
  const pin = (pinInput && pinInput.value || '').trim();
  if (pin.length < 6) { state.error = ERRORS.pin_must_be_6_to_8_digits; render(); return; }
  if (!code) { state.error = 'اكتب كود التفعيل اللي وصلك.'; render(); return; }
  state.busy = true; state.error = null; render();
  try {
    await rpc('dash_activate', { p_code: code, p_pin: pin });
    await load(pin);
  } catch (problem) {
    state.error = ERRORS[problem.message] || 'التفعيل متمّش. جرّب تاني.';
    state.phase = 'activate';
  }
  state.busy = false;
  render();
}

async function refresh() {
  state.busy = true; state.error = null; render();
  try { await load(state.pin); } catch (problem) { state.error = ERRORS[problem.message] || 'التحديث فشل. جرّب تاني.'; }
  state.busy = false;
  render();
}

async function showPhoto(id) {
  state.notes[id] = null;
  try {
    const value = await rpc('dash_guide_photo', { p_pin: state.pin, p_guide: id, p_kind: 'license' });
    if (!value) state.notes[id] = 'مفيش صورة رخصة محفوظة للمرشد ده.';
    else state.photos[id] = value.indexOf('data:') === 0 ? value : `data:image/jpeg;base64,${value}`;
  } catch (problem) {
    state.notes[id] = ERRORS[problem.message] || 'الصورة مفتحتش. جرّب تاني.';
  }
  render();
}

app.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'login') submitLogin();
  else if (action === 'activate') submitActivate();
  else if (action === 'refresh') refresh();
  else if (action === 'photo') showPhoto(button.dataset.id);
  else if (action === 'logout') {
    state.data = null; state.pin = ''; state.photos = {}; state.notes = {}; state.error = null;
    state.phase = 'login'; render();
  } else if (action === 'install' && state.install) {
    state.install.prompt();
    state.install = null;
    render();
  }
});

app.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  if (event.target && event.target.id === 'pin') {
    if (state.phase === 'activate') submitActivate(); else submitLogin();
  } else if (event.target && event.target.id === 'code') {
    const pin = document.getElementById('pin');
    if (pin) pin.focus();
  }
});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  state.install = event;
  if (state.phase === 'ready') render();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

boot();
