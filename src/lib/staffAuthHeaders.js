const STAFF_TAB_STORAGE_KEY = 'tf_staff_tab_user';

/**
 * Resolves the active staff Bearer token from the passed user prop,
 * falling back to sessionStorage if the prop doesn't carry authToken.
 */
export function getStaffAuthToken(user) {
  if (user?.authToken) return user.authToken;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(STAFF_TAB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.authToken || null;
  } catch {
    return null;
  }
}

export function buildStaffAuthHeaders(user, extraHeaders = {}) {
  const headers = { ...extraHeaders };
  const token = getStaffAuthToken(user);
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}
