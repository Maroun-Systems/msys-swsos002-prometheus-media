# The 0.1.0 migration, not applied

The first migration (0.1.0) also created `pmedia_downloads` and `pmedia_audit`. It was never applied to any database. Since 0.3.0 the downloads live in the server's memory and the record is outside the core app, so `database/migrations` starts from a migration with the sign-in tables and the access links only. This copy is kept, not deleted, and nothing reads it.
