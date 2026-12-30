# Migrations
Order (run each once, in the SQL Editor):
1. supabase-setup.sql (SKIP on your existing project if albums and photos already exist)
2. migration.sql (replace YOUR_OWNER_EMAIL): owner lock, inquiries. Changes storage policies.
3. migration-02.sql: portfolio columns
4. migration-03.sql: private galleries (needs 2)
5. migration-04.sql: CRM (needs 2 and 4). REWRITES inquiry status: Confirmed->Converted, Closed->Lost
6. migration-05.sql: AI (needs pgvector and steps 1 and 2)
7. migration-06.sql: team (needs 5). Rewrites project stage names
8. migration-07.sql: marketing (needs 5)
## Before
- Back up (BACKUP_AND_RECOVERY.md). Check which tables already exist; never rerun an applied file.
- Note row counts of albums, photos, inquiries. Export inquiries to CSV to keep original statuses.
## After
- Compare row counts. Run `select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity;` (expect no rows from these files). Open health.html.
## If something fails
Files from step 2 on run in one transaction, so a failed file changes nothing: stop and keep the error. Step 1 has no transaction. To undo an applied migration, restore the backup; there are no down scripts.
