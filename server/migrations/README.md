# Migrations of the node database

`server/db.py` applies every `NNNN_name.sql` in this folder that the schema does
not have yet, in name order, when FastAPI starts. It remembers them in the table
`schema_migrations`.

- Never change a file that is merged: add a new one.
- Four digits, then lower case, digits and underscores only: `0002_subscriptions.sql`.
- No schema names in the SQL, so the same files can run in a schema per library.
