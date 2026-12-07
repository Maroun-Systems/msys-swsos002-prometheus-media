-- Run as the database owner with explicit psql identifier variables.
-- For a runtime role separate from the owner of the schema (docs/MEDIA.md, section 3).
GRANT CONNECT ON DATABASE :"database_name" TO :"runtime_role";
GRANT USAGE ON SCHEMA public TO :"runtime_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user", account, session, verification, rate_limit, two_factor TO :"runtime_role";
-- Outside the core app since 0.2.0: the downloads live in memory, not in the database.
-- GRANT SELECT, INSERT, UPDATE ON TABLE pmedia_downloads TO :"runtime_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE pmedia_access_links TO :"runtime_role";
-- GRANT SELECT, INSERT ON TABLE pmedia_audit TO :"runtime_role";
