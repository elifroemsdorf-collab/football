import { createClient } from '@supabase/supabase-js';

// Filled in at build time by vite.config.js from the Vercel environment variables.
const url = __SUPABASE_URL__;
const key = __SUPABASE_KEY__;

let client = null;
let problem = '';
if (!url && !key) problem = 'NO SUPABASE VARIABLES FOUND. ADD VITE_SUPABASE_URL AND VITE_SUPABASE_ANON_KEY IN VERCEL, THEN REDEPLOY.';
else if (!url) problem = 'VITE_SUPABASE_URL IS MISSING IN VERCEL. ADD IT, THEN REDEPLOY.';
else if (!key) problem = 'VITE_SUPABASE_ANON_KEY IS MISSING IN VERCEL. ADD IT, THEN REDEPLOY.';
else if (/^sb_secret_/.test(key) || /service_role/.test(atobSafe(key.split('.')[1]))) {
  problem = 'THE KEY IN VERCEL IS THE SECRET (SERVICE_ROLE) KEY. USE THE ANON / PUBLISHABLE KEY INSTEAD, THEN REDEPLOY.';
} else {
  try {
    client = createClient(url, key, { realtime: { params: { eventsPerSecond: 40 } } });
  } catch (e) {
    problem = 'SUPABASE SETUP ERROR: ' + String(e.message || e).toUpperCase() + ' — CHECK VITE_SUPABASE_URL IN VERCEL.';
  }
}

function atobSafe(s) {
  try { return atob((s || '').replace(/-/g, '+').replace(/_/g, '/')); } catch { return ''; }
}

if (problem) console.warn('[supabase]', problem, { urlFrom: __SUPABASE_URL_SOURCE__, keyFrom: __SUPABASE_KEY_SOURCE__ });

export const configured = Boolean(client);
export const sb = client;
export const configProblem = problem;
export const supabaseUrl = client ? url.replace(/\/+$/, '') : '';
export const supabaseKey = client ? key : '';

// Supabase logins use email, so usernames map to a private placeholder address.
// No email is ever sent (turn OFF "Confirm email" in Supabase — see README).
export const usernameToEmail = (u) => `${u.toLowerCase()}@players.gridiron-rank.app`;
export const USERNAME_RE = /^[a-zA-Z0-9_]{3,16}$/;
