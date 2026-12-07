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

const CUR = { EGP: 'ج.م.' };
const curLabel = (code) => CUR[code] || code || '';

function dayMonth(iso) {
  return iso
    ? new Date(iso).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' })
    : 'مش متسجل';
}

function verOf(key) {
  const list = (state.data.versions || []);
  return list.find((item) => item.app_key === key) || null;
}

function versionBlock(key) {
  const item = verOf(key);
  if (!item) {
    return `<p class="line">النسخة المنشورة: <b>لا توجد قراءة بعد</b></p>`;
  }
  return `<div class="vrow">
      <span class="vrow-key">النسخة المنشورة</span>
      <span class="vrow-val"><b>${esc(item.version)}</b> — ${dayMonth(item.released_at)}</span>
    </div>
    <p class="read">اتقرأت ${when(item.read_at)} من ريليز GitHub</p>`;
}

function tile(value, label, hint) {
  return `<div class="stat"><b>${value}</b><span>${esc(label)}</span>${hint ? `<i>${esc(hint)}</i>` : ''}</div>`;
}

function viewReady() {
  const data = state.data;
  const guide = data.guide || {};
  const lampo = data.lampo || {};
  const ads = data.ads || {};
  const guides = guide.guides_list || [];
  const bookings = guide.bookings_list || [];
  const complaints = guide.complaints_list || [];
  const install = state.install
    ? `<div class="install"><p>تقدر تضيفها أيقونة على الشاشة الرئيسية.</p><button class="btn" data-action="install">أضف للتطبيق</button></div>`
    : '';
  const stamp = (iso) => `اتقرأ ${when(iso)}`;

  const lampoTest = Number(lampo.posts || 0) > 0 && Number(lampo.posts_today || 0) === Number(lampo.posts || 0)
    ? `<div class="note-box"><b>المنشورات دي تجربة</b>المنشورين اللي فوق كتبهم الوكيل النهاردة وهو بيجرّب تاب المجتمع في التطبيق. مفيش ناس حقيقية كتبت لسه.</div>`
    : '';

  const adsRows = (ads.per_app || []).map((row) => `<div class="row">
      <div class="row-main"><div class="row-name">${esc(row.app)}</div></div>
      <div class="row-value">${num(row.impressions)} ظهور · ${num(row.earnings)} ${esc(curLabel(ads.currency))}</div>
    </div>`).join('');

  const adsBody = ads.day
    ? `<div class="stats">
        ${tile(num(ads.impressions), 'مرات الظهور')}
        ${tile(`${num(ads.earnings)} ${esc(curLabel(ads.currency))}`, 'الأرباح المقدّرة')}
      </div>
      <div class="rows">${adsRows}</div>
      <p class="read">معدل المطابقة ${num(ads.match_rate)}٪. الحساب بيحسب بالجنيه المصري، والفرق بين المجموع والمجموع الفرعي تقريب في المليم.</p>`
    : `<p class="line">لا توجد قراءة بعد ليوم ${day(ads.want_day)}${ads.last_day ? ` — آخر يوم متسجل ${day(ads.last_day)}` : ''}.</p>`;

  const details = `
    ${guides.length ? `<h2>مرشدين مستنيين</h2><div class="list">${guides.map(guideCard).join('')}</div>` : ''}
    ${bookings.length ? `<h2>الحجوزات</h2><div class="list">${bookings.map(bookingCard).join('')}</div>` : ''}
    ${complaints.length ? `<h2>الشكاوي</h2><div class="list">${complaints.map(complaintCard).join('')}</div>` : ''}`;

  return `
  <header class="bar">
    <div class="bar-title">لوحة أوميجا</div>
    <div class="bar-actions">
      <button class="btn btn-ghost" data-action="refresh" ${state.busy ? 'disabled' : ''}>${state.busy ? 'بيحدّث…' : 'تحديث'}</button>
      <button class="btn btn-ghost" data-action="logout">خروج</button>
    </div>
  </header>
  ${state.error ? `<p class="error">${esc(state.error)}</p>` : ''}
  ${install}

  <section class="panel">
    <div class="panel-head"><h2>مرشد مصر</h2><span class="panel-stamp">${stamp(data.read_at)}</span></div>
    <div class="stats">
      ${tile(num(guide.pending), 'مرشدين مستنيين مراجعة')}
      ${tile(num(guide.live), 'مرشدين شغالين')}
      ${tile(num(guide.bookings), 'حجوزات', Number(guide.bookings_pending || 0) ? `${num(guide.bookings_pending)} مستنية رد` : '')}
      ${tile(num(guide.complaints_open), 'شكاوي مفتوحة')}
    </div>
    <dl class="facts">
      <div class="fact"><dt>أجهزة فتحت التطبيق</dt><dd>${num(guide.installs)}</dd></div>
      <div class="fact"><dt>منهم في آخر ٧ أيام</dt><dd>${num(guide.installs_7d)}</dd></div>
    </dl>
    <p class="read">اتقرأت ${when(data.read_at)} من قاعدة مرشد مصر نفسها.</p>
  </section>

  <section class="panel">
    <div class="panel-head"><h2>الكراسة (Lampo Note)</h2></div>
    <div class="stats">
      ${tile(num(lampo.posts), 'منشورات في المجتمع')}
      ${tile(num(lampo.comments), 'تعليقات')}
      ${tile(num(lampo.reports_open), 'بلاغات مستنية')}
    </div>
    ${versionBlock('lampo-note')}
    ${lampoTest}
    <p class="read">الأرقام اتقرأت ${when(data.read_at)} من قاعدة الكراسة.</p>
  </section>

  <section class="panel">
    <div class="panel-head"><h2>قاسم</h2><span class="panel-stamp">تقسيم الفاتورة</span></div>
    ${versionBlock('qassem')}
  </section>

  <section class="panel">
    <div class="panel-head"><h2>ميلوديا</h2><span class="panel-stamp">اكتشاف الموسيقى</span></div>
    ${versionBlock('melodia')}
  </section>

  <section class="panel">
    <div class="panel-head"><h2>الإعلانات</h2><span class="panel-stamp">${ads.day ? `يوم ${day(ads.day)}` : `يوم ${day(ads.want_day)} ناقص`}</span></div>
    ${adsBody}
  </section>

  ${details}
  <p class="foot">كل رقم هنا من مصدره، ومكتوب جنبه الوقت اللي اتقرأ فيه أو اليوم اللي بيغطيه. مفيش حاجة بتتعدل من اللوحة: قبول مرشد أو الرد على شكوى لسه مستني موافقتك.</p>`;
}

function render() {
  if (state.phase === 'ready' && state.data) app.innerHTML = viewReady();
  else if (state.phase === 'activate') app.innerHTML = viewActivate();
  else if (state.phase === 'login') app.innerHTML = viewLogin();
  else app.innerHTML = viewCheck();
}

async function load(pin) {
  const data = await rpc('dash_board', { p_pin: pin });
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
    await rpc('dash_board', { p_pin: '' });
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
