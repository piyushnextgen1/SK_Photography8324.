# Test report
| Test | Expected | Actual | Result |
|---|---|---|---|
| All SQL files in order, with old sample data | Apply, data kept | Applied, Closed became Lost | Pass (local Postgres, stand-in auth/storage) |
| Tables without row security | None | None | Pass (local) |
| Member reads private tables, writes albums/storage | Blocked | Blocked | Pass (local) |
| Visitor reads CRM, calls private functions | Blocked | Blocked | Pass (local) |
| Screens of earlier phases | No failures | 73 of 73 checks passed | Pass (simulated backend) |
| Real Supabase, login, storage, signed URLs | Works | Not run | Untested |
| Edge functions, AI provider, downloads | Works | Not run | Untested |
| Performance (LCP, INP, CLS), slow network, large collections | Good | Not measured | Untested |
| Real phones, accessibility audit, backup restore | Works | Not run | Untested |
