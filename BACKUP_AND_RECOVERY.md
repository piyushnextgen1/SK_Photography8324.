# Backup and recovery
- Database: check what your Supabase plan backs up. Before any migration also run `supabase db dump -f schema.sql` and `supabase db dump --data-only -f data.sql` (keep private).
- Photographs: database backups do not include storage files. Keep your originals on two drives, and download both buckets periodically.
- Code: keep each ZIP and use a private Git repository.
- Restore: practise on a test project with psql (schema, then data); re-upload photos to the same paths. Login accounts may need recreating.
- Deleted records: restore from backup; there is no recycle bin.
- Leaked key: rotate it in the provider or Supabase dashboard, update secrets or supabase.js, redeploy.
Nothing here has been verified by a restore yet.
