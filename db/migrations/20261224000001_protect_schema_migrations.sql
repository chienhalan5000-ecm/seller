-- migrate:up
-- Default privileges let the app role write every new table. It must not be able to change what dbmate believes has run.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.schema_migrations FROM seller_app;

-- migrate:down
GRANT INSERT, UPDATE, DELETE ON public.schema_migrations TO seller_app;
