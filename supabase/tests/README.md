# Kiểm thử database

Các file `*.test.sql` kiểm RLS và trigger trên một Postgres thử nghiệm, không chạy trên database thật.
Mỗi file tự mở transaction và `ROLLBACK` ở cuối, lỗi được báo bằng `RAISE EXCEPTION 'FAIL: ...'`.

- `00_stub.sql`: bản giả tối thiểu của Supabase (role, `auth.uid()`, `auth.jwt()`, `storage`).
- `rls.test.sql`: mọi bảng public bật RLS, có policy, và người này không đọc ghi được dữ liệu người kia.
- `feedback_guard.test.sql`: giới hạn và chống giả mạo khi gửi feedback.

Chạy tại máy (cần một Postgres thử nghiệm, script tạo lại database `mt_test`):

```bash
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres ./scripts/db-test.sh
```

CI chạy script này ở job `database` cho mọi pull request.
