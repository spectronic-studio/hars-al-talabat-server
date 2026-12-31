(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const state = { user: null, role: null, permissions: {}, workspaces: [], workspaceId: '', workspaceName: '', store: null, orders: [], filter: 'all', offset: 0, loading: false };
  const knownStatus = {
    new: ['بانتظار المراجعة', 'pending'], wait: ['بانتظار المراجعة', 'pending'], await_confirm: ['بانتظار تأكيد الزبون', 'pending'],
    confirmed: ['مؤكد', 'confirmed'], ready: ['جاهز للتسليم', 'preparing'], shipment_created: ['تم تجهيز الشحنة', 'preparing'],
    shipped: ['أُرسل للناقل', 'preparing'], in_transit: ['قيد التوصيل', 'preparing'], delivered: ['تم التسليم', 'delivered'],
    cancelled: ['ملغي', 'cancelled'], returned: ['مرتجع', 'returned']
  };
  const isPending = order => ['new', 'wait', 'await_confirm'].includes(String(order.status || '').toLowerCase());
  const isConfirmed = order => ['confirmed'].includes(String(order.status || '').toLowerCase());
  const isPreparing = order => ['ready', 'shipment_created', 'shipped', 'in_transit'].includes(String(order.status || '').toLowerCase());
  const canWrite = () => state.role === 'owner' || !!state.permissions['orders:write'];
  const money = value => `${Math.round(Number(value) || 0).toLocaleString('fr-DZ')} دج`;
  const phoneDigits = phone => String(phone || '').replace(/\D/g, '').replace(/^0/, '213');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const statusInfo = status => knownStatus[String(status || '').toLowerCase()] || ['قيد المتابعة', ''];
  const humanDate = value => {
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return '—';
    return new Intl.DateTimeFormat('ar-DZ', { dateStyle: 'medium', timeStyle: 'short' }).format(d);
  };
  function announce(message, error = false) {
    const el = $('#teamStatus');
    el.textContent = message || '';
    el.classList.toggle('is-error', !!error);
    if (message) window.setTimeout(() => { if (el.textContent === message) el.textContent = ''; }, 5000);
  }
  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (state.workspaceId) headers.set('x-workspace-id', state.workspaceId);
    if (options.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
    const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, headers });
    const type = response.headers.get('content-type') || '';
    const data = type.includes('application/json') ? await response.json() : null;
    if (!response.ok) {
      const error = new Error(data?.error || `تعذّر إكمال الطلب (${response.status})`);
      error.status = response.status; error.data = data;
      throw error;
    }
    return data;
  }
  const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) });

  function showLogin(message = '') {
    $('#teamShell').hidden = true;
    $('#teamLogin').hidden = false;
    if (message) { $('#teamLoginError').textContent = message; $('#teamLoginError').hidden = false; }
  }
  function selectStaffWorkspace(workspaces) {
    return workspaces.find(w => w.role === 'staff' || w.role === 'readonly') || null;
  }
  function fillWorkspaces() {
    const select = $('#teamWorkspace');
    select.replaceChildren();
    state.workspaces.filter(w => w.role === 'staff' || w.role === 'readonly').forEach(w => {
      const option = document.createElement('option'); option.value = w.id; option.textContent = w.name; option.selected = w.id === state.workspaceId; select.append(option);
    });
    select.closest('.workspace-select-wrap').hidden = state.workspaces.filter(w => w.role === 'staff' || w.role === 'readonly').length < 2;
  }
  async function acceptSession(me) {
    state.user = me.user;
    state.workspaces = me.workspaces || [];
    if (me.role === 'owner') {
      const staffWorkspace = selectStaffWorkspace(state.workspaces);
      if (!staffWorkspace) { location.replace('/merchant'); return false; }
      state.workspaceId = staffWorkspace.id;
      me = await api('/api/auth/me');
    } else state.workspaceId = me.workspaceId;
    if (!me.workspaceId || me.role === 'owner') { location.replace('/merchant'); return false; }
    state.role = me.role;
    state.permissions = me.permissions || {};
    state.user = me.user;
    document.documentElement.dataset.role = state.role;
    document.title = state.role === 'readonly' ? 'مساحة القراءة | فريق المتجر · HARES' : 'مساحة الفريق | HARES';
    $('#roleLabel').textContent = state.role === 'readonly' ? 'قراءة فقط' : 'موظف';
    const identity = state.user?.email || state.user?.phone || 'عضو الفريق';
    $('#userName').textContent = identity;
    $('#userAvatar').textContent = identity.trim().slice(0, 1).toLocaleUpperCase('ar');
    fillWorkspaces();
    $('#teamLogin').hidden = true;
    $('#teamShell').hidden = false;
    await loadData(true);
    return true;
  }
  async function bootstrap() {
    try {
      const me = await api('/api/auth/me');
      const selected = state.workspaceId ? await api('/api/auth/me') : me;
      if (selected.role === 'owner' && selectStaffWorkspace(selected.workspaces || [])) {
        state.workspaceId = selectStaffWorkspace(selected.workspaces).id;
        const scoped = await api('/api/auth/me');
        if (scoped.workspaceId !== state.workspaceId) throw new Error('تعذّر اختيار مساحة الفريق');
        return await acceptSession(scoped);
      }
      return await acceptSession(selected);
    } catch (error) {
      if (error.status === 401) { showLogin(); return; }
      showLogin(error.message || 'تعذّر تحميل مساحة الفريق. حاول مجدداً.');
    }
  }
  async function loadData(reset = false) {
    if (state.loading) return;
    state.loading = true;
    if (reset) { state.offset = 0; state.orders = []; $('#orderList').innerHTML = '<div class="empty-state"><div class="empty-symbol">◌</div><strong>جاري تحميل الطلبات</strong></div>'; }
    try {
      const [storeResult, orderResult] = await Promise.all([
        api('/api/merchant/store'),
        api(`/api/merchant/orders?limit=100&offset=${state.offset}`)
      ]);
      state.store = storeResult.store || null;
      state.workspaceName = state.store?.name || state.user?.workspaceName || 'متجر الفريق';
      const incoming = orderResult.orders || [];
      state.orders = reset ? incoming : state.orders.concat(incoming);
      state.offset = state.orders.length;
      $('#storeLabel').textContent = state.workspaceName + (state.store?.slug ? ` · /s/${state.store.slug}` : '');
      $('#loadMore').hidden = incoming.length < 100;
      paint();
    } catch (error) {
      if (error.status === 401) { showLogin('انتهت الجلسة. سجّل الدخول مجدداً.'); return; }
      announce(error.message || 'تعذّر تحميل الطلبات.', true);
      $('#orderList').innerHTML = '<div class="empty-state"><div class="empty-symbol">!</div><strong>تعذّر تحميل القائمة</strong><p>تحقق من الاتصال ثم أعد المحاولة.</p></div>';
    } finally { state.loading = false; }
  }
  function countToday() {
    const today = new Date();
    return state.orders.filter(o => { const d = new Date(o.createdAt); return Number.isFinite(d.getTime()) && d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate(); }).length;
  }
  function visibleOrders() {
    const query = $('#orderSearch').value.trim().toLocaleLowerCase();
    return state.orders.filter(o => {
      const filterMatch = state.filter === 'all' || (state.filter === 'pending' ? isPending(o) : state.filter === 'confirmed' ? isConfirmed(o) : isPreparing(o));
      const search = [o.code, o.customer, o.phone, o.wilaya, o.commune, ...(o.items || []).map(i => i.name_snapshot)].join(' ').toLocaleLowerCase();
      return filterMatch && (!query || search.includes(query));
    });
  }
  function itemSummary(order) {
    const items = Array.isArray(order.items) ? order.items : [];
    if (!items.length) return 'طلب COD';
    const first = items[0];
    return `${first.name_snapshot || 'منتج'}${items.length > 1 ? ` + ${items.length - 1}` : ''}`;
  }
  function totalOf(order) {
    if (order.total != null) return Number(order.total) || 0;
    const subtotal = (order.items || []).reduce((sum, item) => sum + (Number(item.line_total) || (Number(item.qty) || 1) * (Number(item.unit_price) || 0)), 0);
    return subtotal + (Number(order.shipFee) || 0);
  }
  function whatsappLink(order) {
    const phone = phoneDigits(order.phone);
    if (!phone || phone.length < 10) return '';
    const confirmation = order.confirmToken ? `${location.origin}/c/${encodeURIComponent(order.confirmToken)}` : '';
    const body = `السلام عليكم ${order.customer || ''}، معك فريق ${state.workspaceName}. نتابع طلبك ${order.code || ''}.${confirmation ? ` أكّد الطلب من هنا: ${confirmation}` : ''}`;
    return `https://wa.me/${encodeURIComponent(phone)}?${new URLSearchParams({ text: body })}`;
  }
  function orderActions(order) {
    if (!canWrite()) return '<span class="order-more">عرض فقط حسب صلاحيتك</span>';
    const actions = [];
    if (isPending(order)) {
      const wa = whatsappLink(order);
      if (wa) actions.push(`<a class="action whatsapp" href="${esc(wa)}" target="_blank" rel="noopener noreferrer" data-contact="${esc(order.id)}">واتساب</a>`);
      actions.push(`<button class="action confirm" type="button" data-confirm="${esc(order.id)}">تأكيد الطلب</button>`);
      actions.push(`<button class="action cancel" type="button" data-decline="${esc(order.id)}">تعذّر التأكيد</button>`);
    } else if (isConfirmed(order)) actions.push(`<button class="action confirm" type="button" data-ready="${esc(order.id)}">إلى التجهيز</button>`);
    actions.push(`<button class="order-more" type="button" data-detail="${esc(order.id)}">التفاصيل</button>`);
    return actions.join('');
  }
  function card(order) {
    const [label, tone] = statusInfo(order.status);
    return `<article class="order-card" data-order="${esc(order.id)}">
      <div class="order-person"><span class="order-avatar">${esc((order.customer || 'ز').trim().slice(0, 1))}</span><span><strong>${esc(order.customer || 'زبون')}</strong><small>${esc(order.phone || '—')}</small></span></div>
      <span class="order-status ${tone}">${esc(label)}</span>
      <span class="order-location">${esc(order.wilaya || '—')}<small>${esc(order.commune || '')}</small></span>
      <span class="order-product">${esc(itemSummary(order))}<small>${esc(humanDate(order.createdAt))}</small></span>
      <span class="order-total">${esc(money(totalOf(order)))}<small>${esc(order.code || '')}</small></span>
      <div class="order-actions">${orderActions(order)}</div>
    </article>`;
  }
  function paint() {
    const waiting = state.orders.filter(isPending).length;
    const confirmed = state.orders.filter(isConfirmed).length;
    $('#metricWaiting').textContent = String(waiting);
    $('#metricConfirmed').textContent = String(confirmed);
    $('#metricToday').textContent = String(countToday());
    $('#railCount').textContent = String(state.orders.length);
    $('#railPending').textContent = String(waiting);
    $('#welcomeTitle').textContent = state.workspaceName ? `مهام ${state.workspaceName} اليوم` : 'مهام متجرك اليوم';
    const visible = visibleOrders();
    $('#listCount').textContent = `${visible.length.toLocaleString('ar-DZ')} من ${state.orders.length.toLocaleString('ar-DZ')} طلب`;
    $('#orderList').innerHTML = visible.length ? visible.map(card).join('') : `<div class="empty-state"><div class="empty-symbol">${state.orders.length ? '⌕' : '✓'}</div><strong>${state.orders.length ? 'لا توجد نتائج مطابقة' : 'لا توجد طلبات بعد'}</strong><p>${state.orders.length ? 'غيّر البحث أو عامل التصفية.' : 'ستظهر الطلبات هنا عندما يرسل الزبائن طلباتهم إلى المتجر.'}</p></div>`;
  }
  function showDetail(id) {
    const order = state.orders.find(o => o.id === id); if (!order) return;
    const [label, tone] = statusInfo(order.status);
    const events = (order.events || []).slice(0, 8).map(event => `<div class="event">${esc(String(event.event_type || 'تحديث').replace(/[._]/g, ' '))}<time>${esc(humanDate(event.created_at))}</time></div>`).join('') || '<div class="event">لا يوجد سجل أحداث إضافي.</div>';
    $('#orderDetail').innerHTML = `<p class="eyebrow">تفاصيل الطلب</p><h2 class="detail-title">${esc(order.customer || 'زبون')} · ${esc(order.code || '')}</h2>
      <div style="margin-bottom:12px"><span class="order-status ${tone}">${esc(label)}</span></div>
      <div class="detail-grid"><div class="detail-cell"><small>الهاتف</small><b dir="ltr">${esc(order.phone || '—')}</b></div><div class="detail-cell"><small>الموقع</small><b>${esc([order.wilaya, order.commune].filter(Boolean).join(' · ') || '—')}</b></div><div class="detail-cell"><small>العنوان</small><b>${esc(order.address || '—')}</b></div><div class="detail-cell"><small>الإجمالي المعروض</small><b>${esc(money(totalOf(order)))}</b></div><div class="detail-cell"><small>المنتجات</small><b>${esc((order.items || []).map(i => `${i.name_snapshot || 'منتج'} × ${i.qty}`).join('، ') || 'طلب COD')}</b></div><div class="detail-cell"><small>تاريخ الطلب</small><b>${esc(humanDate(order.createdAt))}</b></div>${order.tracking ? `<div class="detail-cell"><small>رقم التتبع</small><b dir="ltr">${esc(order.tracking)}</b></div>` : ''}</div>
      <div class="detail-events"><h3>آخر النشاط</h3>${events}</div>`;
    $('#orderDialog').showModal();
  }
  async function confirmOrder(id) {
    const order = state.orders.find(o => o.id === id); if (!order || !canWrite()) return;
    const button = $(`[data-confirm="${CSS.escape(id)}"]`); if (button) button.disabled = true;
    try {
      await post(`/api/merchant/orders/${encodeURIComponent(id)}/contact`, { outcome: 'confirmed', note: 'تأكيد الطلب مع الزبون من مساحة الفريق' });
      announce(`تم تسجيل تأكيد ${order.code || 'الطلب'}.`);
      await loadData(true);
    } catch (error) { announce(error.message || 'تعذّر تأكيد الطلب.', true); if (button) button.disabled = false; }
  }
  async function declineOrder(id) {
    const order = state.orders.find(o => o.id === id); if (!order || !canWrite()) return;
    const reason = window.prompt('اكتب سبب تعذّر التأكيد (سيُسجل في سجل الطلب):', 'تعذّر الوصول إلى الزبون');
    if (reason === null) return;
    const note = reason.trim(); if (!note) { announce('أدخل سبباً قبل تسجيل تعذّر التأكيد.', true); return; }
    try {
      await post(`/api/merchant/orders/${encodeURIComponent(id)}/contact`, { outcome: 'declined', note });
      announce(`سُجل تعذّر تأكيد ${order.code || 'الطلب'}.`);
      await loadData(true);
    } catch (error) { announce(error.message || 'تعذّر تحديث الطلب.', true); }
  }
  async function markReady(id) {
    const order = state.orders.find(o => o.id === id); if (!order || !canWrite()) return;
    try {
      await post(`/api/merchant/orders/${encodeURIComponent(id)}/status`, { status: 'ready' });
      announce(`نُقل ${order.code || 'الطلب'} إلى التجهيز.`);
      await loadData(true);
    } catch (error) { announce(error.message || 'تعذّر نقل الطلب إلى التجهيز.', true); }
  }
  async function login(event) {
    event.preventDefault();
    const form = event.currentTarget; const fd = new FormData(form); const errorBox = $('#teamLoginError'); const button = form.querySelector('button[type="submit"]');
    errorBox.hidden = true; button.disabled = true;
    try {
      await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ identifier: String(fd.get('identifier') || '').trim(), password: fd.get('password'), totpCode: String(fd.get('totpCode') || '').trim() }) });
      state.workspaceId = '';
      await bootstrap();
      if ($('#teamShell').hidden) return;
      form.elements.password.value = ''; form.elements.totpCode.value = '';
    } catch (error) {
      if (error.data?.code === 'two_factor_required' || error.data?.code === 'invalid_second_factor') {
        $('#teamTotpWrap').hidden = false;
        form.elements.totpCode.focus();
      }
      errorBox.textContent = error.message || 'تعذّر تسجيل الدخول.'; errorBox.hidden = false;
    } finally { button.disabled = false; }
  }
  async function logout() {
    try { await post('/api/auth/logout', {}); } catch {}
    state.user = null; state.role = null; state.permissions = {}; state.workspaceId = ''; state.orders = [];
    showLogin('تم تسجيل الخروج.');
  }
  function bind() {
    $('#teamLoginForm').addEventListener('submit', login);
    $('#teamLogout').addEventListener('click', logout);
    $('#refreshOrders').addEventListener('click', () => loadData(true));
    $('#loadMore').addEventListener('click', () => loadData(false));
    $('#orderSearch').addEventListener('input', paint);
    document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
      state.filter = button.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach(item => item.classList.toggle('active', item === button));
      paint();
    }));
    document.querySelectorAll('[data-focus-filter]').forEach(link => link.addEventListener('click', () => {
      state.filter = link.dataset.focusFilter;
      document.querySelectorAll('[data-filter]').forEach(item => item.classList.toggle('active', item.dataset.filter === state.filter));
      paint();
    }));
    $('#teamWorkspace').addEventListener('change', async event => {
      state.workspaceId = event.target.value;
      try {
        const me = await api('/api/auth/me');
        if (me.workspaceId !== state.workspaceId || me.role === 'owner') throw new Error('تعذّر فتح مساحة الفريق المحددة.');
        state.role = me.role; state.permissions = me.permissions || {}; state.user = me.user;
        $('#roleLabel').textContent = state.role === 'readonly' ? 'قراءة فقط' : 'موظف';
        await loadData(true);
      } catch (error) { announce(error.message, true); }
    });
    $('#orderList').addEventListener('click', event => {
      const confirm = event.target.closest('[data-confirm]'); const decline = event.target.closest('[data-decline]');
      const ready = event.target.closest('[data-ready]'); const detail = event.target.closest('[data-detail]');
      if (confirm) confirmOrder(confirm.dataset.confirm);
      else if (decline) declineOrder(decline.dataset.decline);
      else if (ready) markReady(ready.dataset.ready);
      else if (detail) showDetail(detail.dataset.detail);
    });
    $('#orderList').addEventListener('click', event => {
      const contact = event.target.closest('[data-contact]'); if (!contact || !canWrite()) return;
      const order = state.orders.find(o => o.id === contact.dataset.contact); if (!order) return;
      post(`/api/merchant/orders/${encodeURIComponent(order.id)}/contact`, { outcome: 'contacted', note: 'فتح محادثة واتساب من مساحة الفريق' })
        .then(() => announce(`سُجل بدء التواصل مع ${order.customer || 'الزبون'}.`))
        .catch(error => announce(error.message || 'تعذّر تسجيل التواصل.', true));
    });
    $('#orderDialog').addEventListener('click', event => { if (event.target === $('#orderDialog')) $('#orderDialog').close(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#teamShell').hidden) loadData(true); });
  }
  bind();
  bootstrap();
})();
