/* صلاحيات دقيقة يمنحها مالك المتجر للموظف.
   الدور يبقى السقف الأعلى: readonly للقراءة فقط دائماً، وowner يملك كل شيء،
   وإدارة الأعضاء مقصورة على المالك وحده لمنع تصعيد الصلاحيات. */
const PERMS = ['orders:write', 'orders:delete', 'settings:write', 'audit:read'];

const BASE = {
  owner:   { 'orders:write': true,  'orders:delete': true,  'settings:write': true,  'audit:read': true },
  staff:   { 'orders:write': true,  'orders:delete': false, 'settings:write': true,  'audit:read': false },
  readonly:{ 'orders:write': false, 'orders:delete': false, 'settings:write': false, 'audit:read': false }
};

function effectivePermissions(role, overrides) {
  if (role === 'owner') return { ...BASE.owner };
  if (role !== 'staff') return { ...BASE.readonly };
  const out = { ...BASE.staff };
  if (overrides && typeof overrides === 'object') {
    for (const p of PERMS) if (typeof overrides[p] === 'boolean') out[p] = overrides[p];
  }
  return out;
}

function can(role, overrides, perm) {
  return !!effectivePermissions(role, overrides)[perm];
}

function sanitizeOverrides(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const p of PERMS) if (typeof raw[p] === 'boolean') out[p] = raw[p];
  return out;
}

module.exports = { PERMS, BASE, effectivePermissions, can, sanitizeOverrides };
