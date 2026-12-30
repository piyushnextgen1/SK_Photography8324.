# Deployment
No build step or environment variables. Cloudflare Pages or Netlify suit this and read `_headers`.
1. Upload the folder, without *.sql and supabase/ (and docs if you do not want them public).
2. Add your domain (HTTPS is automatic on both).
3. In Supabase Authentication > URL configuration, set the Site URL.
4. Enter the domain in Growth, download the pages, upload again.
5. Development uses the test project keys in supabase.js; production uses the real ones. Check before each upload.
Functions allow any origin (CORS *); access is controlled by their own sign-in and session checks. Publish only when you approve.
