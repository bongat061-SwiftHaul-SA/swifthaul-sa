-- pg_net is a privileged outbound HTTP facility. Keep it backend-only.
-- The extension is non-relocatable in this staging project, so retain its schema
-- and remove direct client access instead of attempting ALTER EXTENSION SET SCHEMA.
revoke all on schema net from public, anon, authenticated;
grant usage on schema net to service_role;

revoke all privileges on all tables in schema net from public, anon, authenticated;
revoke all privileges on all sequences in schema net from public, anon, authenticated;
revoke execute on all functions in schema net from public, anon, authenticated;

grant select, insert, update, delete on all tables in schema net to service_role;
grant usage, select, update on all sequences in schema net to service_role;
grant execute on all functions in schema net to service_role;
