#!/usr/bin/env bash
# Áp toàn bộ migration vào một database trống rồi chạy các test RLS/trigger.
# Cần biến PG* trỏ tới một Postgres thử nghiệm (PGHOST, PGPORT, PGUSER, PGPASSWORD).
# KHÔNG chạy với database thật: script xoá và tạo lại database "mt_test".
set -euo pipefail
cd "$(dirname "$0")/.."
DB=mt_test
psql -q -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
run() { psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$1" >/dev/null; }
run supabase/tests/00_stub.sql
for f in supabase/migrations/*.sql; do
  run "$f" || { echo "Migration lỗi: $f"; exit 1; }
done
echo "Migrations: $(ls supabase/migrations/*.sql | wc -l) file áp sạch"
for f in supabase/tests/*.test.sql; do
  run "$f" || { echo "Test thất bại: $f"; exit 1; }
  echo "PASS $f"
done
