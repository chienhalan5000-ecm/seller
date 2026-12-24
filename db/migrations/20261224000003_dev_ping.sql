-- migrate:up
CREATE TABLE public.dev_ping (
    id      uuid   PRIMARY KEY,
    version bigint NOT NULL
);

-- migrate:down
DROP TABLE public.dev_ping;
