-- The channels this library subscribes to. One row per channel: a second
-- subscribe keeps the first `since`, so the articles since then are not lost.
-- No tenant column: every library gets its own schema.
CREATE TABLE subscriptions (
    channel text PRIMARY KEY,
    since timestamptz NOT NULL DEFAULT now()
);
