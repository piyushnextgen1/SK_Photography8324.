# Security
- Owner: the owners table. Manager and member: members table. Clients: gallery password, then a 12 hour session.
- Photographer, editor and assistant all have the same member access. No per-permission settings.
- Only the publishable key is in the website. The gallery function uses the service key inside Supabase; the ai function acts as the signed-in owner.
- Keep sign-ups off. Use a strong owner password and enable MFA on your Supabase account.
Known gaps: a team member who signs in on index.html sees the studio screens (database blocks writes and private data); public portfolio files are reachable by URL even when an album is hidden; no in-app password recovery (reset from the Supabase dashboard); no Content-Security-Policy; no independent penetration test.
