// Minimal behaviour tree: the same structure open-world games use for NPC decisions.
// A node is a function (agent, ctx) → 'success' | 'failure' | 'running'.
export const S = 'success', F = 'failure', R = 'running';
/** Try children in order; first one that doesn't fail wins. */
export const selector = (...kids) => (a, c) => { for (const k of kids) { const r = k(a, c); if (r !== F) return r; } return F; };
/** Run children in order; stop at the first that doesn't succeed. */
export const sequence = (...kids) => (a, c) => { for (const k of kids) { const r = k(a, c); if (r !== S) return r; } return S; };
export const cond = fn => (a, c) => (fn(a, c) ? S : F);
export const act = fn => (a, c) => fn(a, c) || S;
