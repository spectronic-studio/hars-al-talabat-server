const mw = require('./middleware');

const HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>بلاغات المتاجر · مالك HARES</title>
  <style>
    :root{color-scheme:light;--bg:#f3f6f5;--surface:#fff;--ink:#172a2c;--muted:#637779;--line:#dce7e4;--brand:#087c70;--danger:#a62e32;--soft:#e7f2ef;--amber:#9b6515}
    *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 system-ui,"Segoe UI",sans-serif}
    header{position:sticky;top:0;z-index:2;background:#102b31;color:#fff;padding:13px max(18px,calc((100vw - 1080px)/2));display:flex;justify-content:space-between;align-items:center;gap:12px}
    header strong{font-size:1rem}header nav{display:flex;gap:8px;flex-wrap:wrap}header a,button{font:inherit;min-height:42px;padding:8px 12px;border:1px solid var(--line);border-radius:9px;background:var(--surface);color:var(--ink);text-decoration:none;cursor:pointer;font-weight:650}
    header a{color:#fff;background:#ffffff12;border-color:#ffffff24}main{max-width:1080px;margin:24px auto;padding:0 16px 48px}.intro{display:flex;justify-content:space-between;align-items:end;gap:16px;flex-wrap:wrap}h1{font-size:clamp(1.5rem,3vw,2rem);line-height:1.25;margin:0}h2{font-size:1.05rem;margin:0}.muted{color:var(--muted);margin:5px 0}.card{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:18px;margin-top:15px;box-shadow:0 8px 24px #173f360b}
    .filters{display:flex;gap:8px;flex-wrap:wrap}.filters button[aria-pressed=true],.primary{background:var(--brand);border-color:var(--brand);color:#fff}.report{border-top:1px solid var(--line);padding:16px 0}.report:first-child{border-top:0}.report-head{display:flex;justify-content:space-between;gap:12px;align-items:start;flex-wrap:wrap}.badge{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:999px;padding:3px 10px;font-size:.82rem;font-weight:650}.badge.new{color:var(--amber);background:#fff8e9}.badge.reviewing{color:#245d91;background:#edf5fc}.badge.actioned{color:#087c70;background:var(--soft)}.badge.dismissed{color:var(--muted);background:#f3f5f5}.meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;color:var(--muted);font-size:.88rem}.details{white-space:pre-wrap;overflow-wrap:anywhere;background:#f8faf9;border:1px solid var(--line);border-radius:9px;padding:12px;margin:12px 0}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.fields label{display:grid;gap:4px;font-weight:650;font-size:.88rem}.fields label.wide{grid-column:1/-1}select,textarea{font:inherit;width:100%;min-height:42px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:white;color:var(--ink)}textarea{min-height:76px;resize:vertical}.notice{min-height:28px;color:var(--brand)}.notice.error{color:var(--danger)}.empty{padding:22px 10px;text-align:center;color:var(--muted)}.login{max-width:470px;margin:40px auto}.login form{display:grid;gap:10px}.login label{display:grid;gap:4px;font-weight:650}.login input{font:inherit;min-height:42px;padding:8px;border:1px solid var(--line);border-radius:8px}
    @media(max-width:600px){header{align-items:flex-start;flex-direction:column}main{margin:16px auto;padding-inline:12px}.card{padding:13px}.fields{grid-template-columns:1fr}.fields label.wide{grid-column:auto}.report-head{display:block}.report-head .badge{margin-top:7px}}
  </style>
</head>
<body>
  <header><strong>HARES · مساحة مالك المنصة</strong><nav><a href="/owner">لوحة المالك</a><a href="/admin">تشغيل المنصة</a><button id="logout" hidden>خروج</button></nav></header>
  <main>
    <section id="login" class="card login"><h1>دخول مالك المنصة</h1><p class="muted">هذه الصفحة مخصصة لمالك المنصة. تتطلب جلسة المنصة المنفصلة.</p><form id="loginForm"><label>البريد<input name="identifier" type="email" required autocomplete="username"></label><label>كلمة المرور<input name="password" type="password" required autocomplete="current-password"></label><label>رمز التحقق إذا كان مفعّلاً<input name="totpCode" inputmode="numeric" autocomplete="one-time-code"></label><button class="primary">دخول</button></form></section>
    <section id="app" hidden>
      <div class="intro"><div><h1>مراجعة بلاغات المتاجر</h1><p class="muted">هوية المبلّغ مخفية. كل تغيير محفوظ بسجل تدقيق المنصة.</p></div><button id="refresh">تحديث القائمة</button></div>
      <p id="message" class="notice" role="status" aria-live="polite"></p>
      <div class="filters" aria-label="تصفية البلاغات"><button data-filter="" aria-pressed="true">الكل</button><button data-filter="new" aria-pressed="false">جديد</button><button data-filter="reviewing" aria-pressed="false">قيد المراجعة</button><button data-filter="actioned" aria-pressed="false">تم اتخاذ إجراء</button><button data-filter="dismissed" aria-pressed="false">مرفوض</button></div>
      <section id="reports" class="card" aria-live="polite"><p class="empty">جارٍ تحميل البلاغات…</p></section>
    </section>
  </main>
  <script>
    const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const labels={new:'جديد',reviewing:'قيد المراجعة',actioned:'تم اتخاذ إجراء',dismissed:'مرفوض'};
    let filter='';
    const message=(text,error=false)=>{const el=document.getElementById('message');el.textContent=text;el.className='notice'+(error?' error':'')};
    async function api(path,method='GET',body){const r=await fetch(path,{method,credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await r.json().catch(()=>({}));if(!r.ok){const e=Error(data.error||'تعذر تنفيذ الطلب');e.code=data.code;throw e}return data}
    async function refresh(){try{const me=await api('/api/platform/me');if(me.role!=='platform_owner')throw Error('هذه الصفحة مخصصة لمالك المنصة');document.getElementById('login').hidden=true;document.getElementById('app').hidden=false;document.getElementById('logout').hidden=false;const result=await api('/api/platform/store-reports'+(filter?'?status='+encodeURIComponent(filter):''));const list=document.getElementById('reports');list.innerHTML=result.reports.length?result.reports.map(r=>'<article class="report"><div class="report-head"><div><h2>'+esc(r.workspace_name||'متجر غير معروف')+'</h2><div class="meta"><span class="mono">/s/'+esc(r.submitted_slug)+'</span><span>·</span><span>'+esc(r.category)+'</span><span>·</span><time>'+esc(new Date(r.created_at).toLocaleString('ar-DZ'))+'</time></div></div><span class="badge '+esc(r.status)+'">'+esc(labels[r.status]||r.status)+'</span></div><div class="details">'+esc(r.details)+'</div>'+(r.merchant_response?'<p><strong>رد التاجر:</strong> '+esc(r.merchant_response)+'</p>':'')+'<p class="muted">حالة المتجر: '+esc(r.platform_status||'active')+(r.published?' · منشور':' · غير منشور')+'</p><form class="fields" data-report="'+esc(r.id)+'"><label>حالة المراجعة<select name="status"><option value="new" '+(r.status==='new'?'selected':'')+'>جديد</option><option value="reviewing" '+(r.status==='reviewing'?'selected':'')+'>قيد المراجعة</option><option value="actioned" '+(r.status==='actioned'?'selected':'')+'>تم اتخاذ إجراء</option><option value="dismissed" '+(r.status==='dismissed'?'selected':'')+'>مرفوض</option></select></label><label>إجراء النشر<select name="storeAction"><option value="none">دون تغيير</option><option value="pause">إيقاف المتجر</option><option value="restore">إعادة السماح بالنشر</option></select></label><label class="wide">ملاحظة المراجعة<textarea name="note" maxlength="1000" placeholder="سبب القرار والخطوة التالية">'+esc(r.platform_note)+'</textarea></label><div class="wide"><button class="primary" type="submit">حفظ المراجعة</button></div></form></article>').join(''):'<p class="empty">لا توجد بلاغات في هذا العرض.</p>';message('تم تحديث البلاغات')}catch(e){if(e.message==='platform unauthorized'||e.message==='unauthorized'){document.getElementById('app').hidden=true;document.getElementById('login').hidden=false;document.getElementById('logout').hidden=true}else message(e.message,true)}}
    document.getElementById('loginForm').addEventListener('submit',async e=>{e.preventDefault();const f=e.target;try{await api('/api/platform/login','POST',{identifier:f.elements.identifier.value,password:f.elements.password.value,totpCode:f.elements.totpCode.value});f.reset();await refresh()}catch(err){message(err.message,true)}});
    document.getElementById('logout').addEventListener('click',async()=>{try{await api('/api/platform/logout','POST',{});await refresh()}catch(e){message(e.message,true)}});
    document.getElementById('refresh').addEventListener('click',refresh);
    document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{filter=button.dataset.filter;document.querySelectorAll('[data-filter]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));refresh()}));
    document.getElementById('reports').addEventListener('submit',async e=>{const form=e.target.closest('[data-report]');if(!form)return;e.preventDefault();const data=new FormData(form);try{await api('/api/platform/store-reports/'+form.dataset.report,'PATCH',{status:data.get('status'),note:data.get('note'),storeAction:data.get('storeAction')});message('تم حفظ المراجعة وإضافتها إلى سجل المنصة');await refresh()}catch(err){message(err.message,true)}});
    refresh();
  </script>
</body>
</html>`;

function send(res) { return mw.html(res, 200, HTML); }
module.exports = { send };
