import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configured = Boolean(url && key);
export const sb = configured ? createClient(url, key, { realtime: { params: { eventsPerSecond: 40 } } }) : null;

// Supabase logins use email, so usernames map to a private placeholder address.
// No email is ever sent (turn OFF "Confirm email" in Supabase — see README).
export const usernameToEmail = (u) => `${u.toLowerCase()}@players.gridiron-rank.app`;
export const USERNAME_RE = /^[a-zA-Z0-9_]{3,16}$/;
