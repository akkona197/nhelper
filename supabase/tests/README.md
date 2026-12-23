# Kiểm thử database

Các file `*.test.sql` kiểm RLS và trigger trên một Postgres thử nghiệm, không chạy trên database thật.
Mỗi file tự mở transaction và `ROLLBACK` ở cuối, lỗi được báo bằng `RAISE EXCEPTION 'FAIL: ...'`.

Chạy: áp toàn bộ `supabase/migrations/*.sql` theo thứ tự tên file vào một database trống
(đã có schema `auth`, `storage` và ba role `anon`, `authenticated`, `service_role`), rồi chạy
`psql -v ON_ERROR_STOP=1 -f supabase/tests/<tên>.test.sql`.
