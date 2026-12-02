import { defineConfig, loadEnv } from 'vite';

// Reads the Supabase URL and public key under any of the common names
// (Vite, Vercel's Supabase integration, Next.js style, new "publishable" keys),
// and cleans up stray spaces, quotes and trailing paths from pasted values.
// Only the PUBLIC key is ever read here — never the service_role / secret key.
const URL_NAMES = [
  'VITE_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_URL',
];
const KEY_NAMES = [
  'VITE_SUPABASE_ANON_KEY',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'VITE_SUPABASE_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY',
  'SUPABASE_ANON_KEY',
  'SUPABASE_PUBLISHABLE_KEY',
];

const clean = (v) => (v || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
const pick = (env, names) => {
  for (const n of names) {
    const v = clean(env[n] ?? process.env[n]);
    if (v) return { name: n, value: v };
  }
  return { name: null, value: '' };
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const url = pick(env, URL_NAMES);
  const key = pick(env, KEY_NAMES);

  let urlValue = url.value;
  if (urlValue) {
    if (!/^https?:\/\//i.test(urlValue)) urlValue = 'https://' + urlValue;
    // People often paste the REST endpoint or add a trailing slash.
    urlValue = urlValue.replace(/\/(rest|auth)\/v1.*$/i, '').replace(/\/+$/, '');
  }

  console.log(
    `[supabase] URL from ${url.name || 'NOT SET'}, key from ${key.name || 'NOT SET'}`
  );

  return {
    define: {
      __SUPABASE_URL__: JSON.stringify(urlValue),
      __SUPABASE_KEY__: JSON.stringify(key.value),
      __SUPABASE_URL_SOURCE__: JSON.stringify(url.name || ''),
      __SUPABASE_KEY_SOURCE__: JSON.stringify(key.name || ''),
    },
  };
});
