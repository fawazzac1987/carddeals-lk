
import { createClient } from '@supabase/supabase-js';

export function getSupabase() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!rawUrl || !key) {
    throw new Error('Supabase environment variables are not configured.');
  }

  // Normalize the URL in case /rest/v1 was accidentally included
  const parsedUrl = new URL(rawUrl.trim());
  parsedUrl.pathname = parsedUrl.pathname
    .replace(/\/rest\/v1\/?$/, '')
    .replace(/\/+$/, '');

  const cleanUrl = parsedUrl.toString().replace(/\/$/, '');

  console.log('Website Supabase host:', parsedUrl.host);
  console.log('Website Supabase path:', parsedUrl.pathname || '/');

  return createClient(cleanUrl, key, {
    auth: {
      persistSession: false,
    },
  });
}
