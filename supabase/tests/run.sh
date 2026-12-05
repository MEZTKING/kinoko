#!/usr/bin/env bash
# Runs the migrations and RLS tests on a throwaway local Postgres database.
# Usage: supabase/tests/run.sh   (needs psql and a local superuser; set PSQL to override)
set -euo pipefail
cd "$(dirname "$0")/.."
PSQL=${PSQL:-psql}
DB=kinoko_test_$$
$PSQL -q -d postgres -c "create database $DB" >/dev/null
trap '$PSQL -q -d postgres -c "drop database if exists $DB" >/dev/null' EXIT
$PSQL -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/auth_stub.sql >/dev/null
for f in migrations/*.sql; do $PSQL -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null; done
$PSQL -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/rls_test.sql
