-- migrate:up
-- The outbox table, the only definition (ADR 0010). Each publishing service copies this file unchanged into a
-- dbmate migration and runs it as <svc>_migrate, which must own the database. Role names come from current_user.
--
-- Rules for the writing service:
--   * update the aggregate first, then insert the outbox row, in one transaction. The row lock on the aggregate is
--     what makes the id order equal to the commit order for that aggregate.
--   * send only the columns the app role may insert; id, created_at and published_at are set here and by the relay.

CREATE TABLE public.outbox (
    id           bigint GENERATED ALWAYS AS IDENTITY,
    event_id     uuid        NOT NULL,
    type         text        NOT NULL,
    aggregate_id text        NOT NULL CHECK (aggregate_id <> ''), -- the Kafka key; without one there is no order
    version      bigint      NOT NULL,
    payload      jsonb       NOT NULL,
    traceparent  text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz,
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- The relay polls this. It holds only unpublished rows, so it stays small whatever the table size.
CREATE INDEX outbox_unpublished ON public.outbox (id) WHERE published_at IS NULL;

-- Normally empty. It keeps the service able to write if maintenance has not run for a week.
CREATE TABLE public.outbox_default PARTITION OF public.outbox DEFAULT;

-- Creates the partitions of today and the next 7 days, and drops at most one partition older than 7 days, only when
-- every row in it is published. The relay calls it every hour. Returns what it did, or why it did not.
CREATE FUNCTION public.outbox_maintain() RETURNS TABLE (action text, partition_name text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET timezone = 'UTC'
SET lock_timeout = '200ms' -- inserts queue behind a waiting DDL lock, so never wait long
AS $$
DECLARE
    app     text := regexp_replace(current_user, '_migrate$', '_app');
    today   date := now()::date;
    d       date;
    pending boolean;
BEGIN
    -- With an older snapshot the check before the drop could miss a row that is already committed.
    IF current_setting('transaction_isolation') <> 'read committed' THEN
        RAISE EXCEPTION 'outbox_maintain needs read committed';
    END IF;

    FOR d IN SELECT today + n FROM generate_series(0, 7) n LOOP
        partition_name := 'outbox_p' || to_char(d, 'YYYYMMDD');
        CONTINUE WHEN to_regclass('public.' || partition_name) IS NOT NULL;
        BEGIN
            -- CREATE then ATTACH: unlike CREATE ... PARTITION OF, this does not block inserts into other partitions.
            EXECUTE format('CREATE TABLE public.%I (LIKE public.outbox INCLUDING CONSTRAINTS)', partition_name);
            EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, %I', partition_name, app);
            EXECUTE format('ALTER TABLE public.outbox ATTACH PARTITION public.%I FOR VALUES FROM (%L) TO (%L)',
                           partition_name, d::timestamptz, (d + 1)::timestamptz);
            action := 'created';
        EXCEPTION
            WHEN lock_not_available THEN action := 'busy';
            WHEN check_violation THEN action := 'in_default'; -- rows of that day are already in outbox_default
        END;
        RETURN NEXT;
    END LOOP;

    DELETE FROM public.outbox_default WHERE published_at IS NOT NULL AND created_at < today - 7;

    FOR partition_name IN
        SELECT c.relname FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
        WHERE i.inhparent = 'public.outbox'::regclass AND c.relname ~ '^outbox_p[0-9]{8}$'
          AND c.relname::text < 'outbox_p' || to_char(today - 7, 'YYYYMMDD')
        ORDER BY 1
    LOOP
        EXECUTE format('SELECT EXISTS (SELECT FROM public.%I WHERE published_at IS NULL)', partition_name) INTO pending;
        IF NOT pending THEN
            BEGIN
                -- DROP needs the lock on the parent too. Take both, look again, and only then drop.
                EXECUTE format('LOCK TABLE ONLY public.outbox, ONLY public.%I IN ACCESS EXCLUSIVE MODE', partition_name);
                EXECUTE format('SELECT EXISTS (SELECT FROM public.%I WHERE published_at IS NULL)', partition_name) INTO pending;
                IF NOT pending THEN
                    EXECUTE format('DROP TABLE public.%I', partition_name);
                    action := 'dropped';
                END IF;
            EXCEPTION
                WHEN lock_not_available THEN action := 'busy';
            END;
        END IF;
        IF pending THEN
            action := 'kept_unpublished';
        END IF;
        RETURN NEXT;
        EXIT WHEN NOT pending; -- one attempt per call keeps the locks short
    END LOOP;
END
$$;

DO $$
DECLARE
    svc text := substring(current_user FROM '^(.+)_migrate$');
BEGIN
    IF svc IS NULL THEN
        RAISE EXCEPTION 'outbox.sql must run as <svc>_migrate, not as %', current_user;
    END IF;
    -- Undo default privileges first: the app role may only add events, never read, change or remove them.
    EXECUTE format('REVOKE ALL ON public.outbox, public.outbox_default FROM PUBLIC, %I, %I', svc || '_app', svc || '_relay');
    EXECUTE format('GRANT INSERT (event_id, type, aggregate_id, version, payload, traceparent) ON public.outbox TO %I', svc || '_app');
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), svc || '_relay');
    EXECUTE format('GRANT USAGE ON SCHEMA public TO %I, %I', svc || '_app', svc || '_relay');
    EXECUTE format('GRANT SELECT, UPDATE (published_at) ON public.outbox TO %I', svc || '_relay');
    REVOKE ALL ON FUNCTION public.outbox_maintain() FROM PUBLIC;
    EXECUTE format('REVOKE ALL ON FUNCTION public.outbox_maintain() FROM %I', svc || '_app');
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.outbox_maintain() TO %I', svc || '_relay');
END
$$;

SELECT * FROM public.outbox_maintain();

-- migrate:down
DROP TABLE public.outbox;
DROP FUNCTION public.outbox_maintain();
