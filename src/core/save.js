const KEY = 'sbitar36.career.v2';
export function loadCareer() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } }
export function saveCareer(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode */ } }
export function clearCareer() { try { localStorage.removeItem(KEY); } catch { /* */ } }
