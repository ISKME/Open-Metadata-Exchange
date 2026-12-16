-- The channels this library subscribes to (#356). One row per channel: a second
-- subscribe keeps the first `since`, so the articles since then are not lost.
-- No tenant column: every library gets its own schema (ADR 0011 §4).
CREATE TABLE subscriptions (
    channel text PRIMARY KEY,
    since timestamptz NOT NULL DEFAULT now()
);
