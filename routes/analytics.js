/* M5: تقارير التحليلات والمصاريف — workspace_id من الجلسة، فصل الإيرادات عن الربح التقديري */
const mw = require('../middleware');
const merchant = require('./merchant');
const ad = require('../db/analytics-data');
const marketing = require('../db/marketing-data');
const subs = require('../db/subscriptions');

const EXP = /^\/api\/merchant\/expenses$/;
const EXP_ID = /^\/api\/merchant\/expenses\/([0-9a-f-]{36})$/i;

async function handle(req, res, p, url) {
  if (!p.startsWith('/api/merchant/')) return false;
  const M = req.method;
  const q = Object.fromEntries(url.searchParams);

  if (p === '/api/merchant/subscription' && M === 'GET') return merchant.run(req, res, url, async ctx =>
    ({ body: { ok: true, ...await subs.overview(ctx.workspace.id) } }));
  if (p === '/api/merchant/subscription/request' && M === 'POST') return merchant.run(req, res, url, async ctx =>
    ({ status: 201, body: { ok: true, request: await subs.requestPlan(ctx.workspace.id, (await mw.readBody(req, 4096)).plan) } }),
    { minRole: 'owner', write: true });

  if (p === '/api/merchant/marketing' && M === 'GET') return merchant.run(req, res, url, async ctx => {
    await subs.feature(ctx.workspace.id, 'marketing');
    return { body: { ok: true, ...await marketing.list(ctx.workspace.id) } };
  });
  const mk = p.match(/^\/api\/merchant\/(campaigns|discounts)(?:\/([0-9a-f-]{36}))?$/i);
  if (mk && ((M === 'POST' && !mk[2]) || (M === 'PATCH' && mk[2]))) return merchant.run(req, res, url, async ctx => {
    try {
      await subs.feature(ctx.workspace.id, 'marketing');
      const body = await mw.readBody(req, 8192);
      const item = mk[2] ? await marketing.toggle(ctx.workspace.id, mk[1], mk[2], body.active) :
        mk[1] === 'campaigns' ? await marketing.createCampaign(ctx.workspace.id, body) : await marketing.createDiscount(ctx.workspace.id, body);
      return { status: mk[2] ? 200 : 201, body: { ok: true, item } };
    } catch (e) { if (e.status) return { status: e.status, body: { ok: false, error: e.message } }; throw e; }
  }, { minRole: 'staff', permission: 'orders:write', write: true });

  if (p === '/api/merchant/analytics' && M === 'GET') {
    return merchant.run(req, res, url, async ctx => {
      try { await subs.feature(ctx.workspace.id, 'reports'); return { body: await ad.getAnalytics(ctx.workspace.id, q) }; }
      catch (e) { if (e.status) return { status: e.status, body: { ok: false, error: e.message } }; throw e; }
    });
  }
  if (EXP.test(p)) {
    if (M === 'GET') return merchant.run(req, res, url, async ctx => {
      try { await subs.feature(ctx.workspace.id, 'reports'); return { body: { ok: true, expenses: await ad.listExpenses(ctx.workspace.id, q) } }; }
      catch (e) { if (e.status) return { status: e.status, body: { ok: false, error: e.message } }; throw e; }
    });
    if (M === 'POST') return merchant.run(req, res, url, async ctx => {
      try {
        await subs.feature(ctx.workspace.id, 'reports');
        const body = await mw.readBody(req, 4096);
        const expense = await ad.createExpense(ctx.workspace.id, body || {});
        await mw.audit(ctx.workspace.id, ctx.session.user_id, 'expense.created', req, { reason: expense.kind }, 'expense', expense.id);
        return { status: 201, body: { ok: true, expense } };
      } catch (e) { if (e.status) return { status: e.status, body: { ok: false, error: e.message } }; throw e; }
    }, { minRole: 'staff', permission: 'orders:write', write: true });
  }
  const em = p.match(EXP_ID);
  if (em && M === 'DELETE') return merchant.run(req, res, url, async ctx => {
    try {
      await subs.feature(ctx.workspace.id, 'reports');
      await ad.deleteExpense(ctx.workspace.id, em[1]);
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'expense.deleted', req, {}, 'expense', em[1]);
      return { body: { ok: true } };
    } catch (e) { if (e.status) return { status: e.status, body: { ok: false, error: e.message } }; throw e; }
  }, { minRole: 'owner', write: true });

  return false;
}

module.exports = { handle };
