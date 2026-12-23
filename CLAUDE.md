# Master Task (repo nhelper)

Lịch tuần và quản lý task cá nhân. Giao diện tiếng Việt. Bản chạy thật: https://master-task.akkona197.workers.dev

File này để người mới hoặc AI agent nắm repo trong 30 phút và sửa một chỗ mà không làm hỏng chỗ khác.

## Stack

TanStack Start + React 19 + TypeScript + Tailwind 4 + shadcn/ui. Dữ liệu: Supabase (Postgres, Auth, Storage, Realtime, Edge Functions). Hosting: Cloudflare Workers, tự deploy khi merge vào `main`.

## Bản đồ thư mục: việc gì nằm ở đâu

| Thư mục                      | Chứa gì                                                                      | Quy tắc                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/lib/`                   | Logic không phụ thuộc React. Hàm tính toán phải thuần và có test `*.test.ts` | Mọi quy tắc nghiệp vụ nằm ở đây. `analytics.ts` là module duy nhất trong thư mục này được gọi Supabase |
| `src/routes/`                | Mỗi file một màn hình                                                        | Màn hình chỉ lấy dữ liệu, gọi hàm trong `lib/`, vẽ giao diện                                           |
| `src/components/`            | Thành phần dùng chung giữa các màn hình                                      | `ui/` là shadcn, không sửa tay                                                                         |
| `src/context/`               | Trạng thái toàn app: đăng nhập, tuỳ chọn giao diện                           |                                                                                                        |
| `src/hooks/`                 | Hook dùng chung (nhắc việc)                                                  |                                                                                                        |
| `src/integrations/supabase/` | Client và kiểu dữ liệu sinh tự động                                          | Không sửa tay                                                                                          |
| `supabase/migrations/`       | Lịch sử thay đổi database                                                    | Chỉ thêm file mới, không sửa file cũ                                                                   |
| `supabase/functions/`        | Edge Function (`parse-tasks` cho AI Inbox)                                   | Deploy tay: `supabase functions deploy parse-tasks`                                                    |
| `supabase/tests/`            | Test RLS và trigger                                                          | Bảng mới phải có test                                                                                  |

## Luật để các phần không chạm vào nhau

1. **Một quy tắc nghiệp vụ, một chỗ định nghĩa.** "Ngày này có những việc gì" chỉ nằm trong `itemsForDay` (`src/lib/scheduling.ts`). Lịch, Workload, Trang chủ đều gọi hàm này. Không viết lại vòng lặp trong màn hình.
2. **Tuần bắt đầu từ thứ Hai** (`WEEK_STARTS_ON = 1`). Ngày lưu dạng `yyyy-MM-dd` qua `fmtDate`, không tự cắt chuỗi ISO.
3. **Mọi bảng public phải bật RLS và có policy theo `auth.uid() = user_id`.** CI thất bại nếu thiếu.
4. **HTML do người dùng nhập** phải qua `safeHtml` (`src/lib/sanitize.ts`) trước khi đưa vào `dangerouslySetInnerHTML`.
5. **Khoá bí mật không vào repo và không vào code trình duyệt.** Trình duyệt chỉ dùng publishable key. `ANTHROPIC_API_KEY` chỉ nằm trong secret của Edge Function.
6. **Không commit thẳng vào `main`.** Mỗi thay đổi một nhánh, một pull request, CI xanh rồi merge.
7. **Lời báo lỗi cho người dùng viết bằng tiếng Việt, nói rõ chuyện gì và làm gì tiếp.** Mọi toast lỗi đi qua `friendlyError` (`src/lib/errors.ts`), không hiện nguyên `error.message` của thư viện.

8. **Dữ liệu sử dụng chỉ ghi qua `track()`** (`src/lib/analytics.ts`), không tự insert vào `usage_events`. Không đưa nội dung của người dùng vào `props`. Sự kiện mới phải được thêm vào `docs/DATA.md`.

## Trước khi mở pull request

```bash
npx tsc --noEmit        # kiểu
npm run lint            # eslint
npm test                # test logic
npm run build           # build production
./scripts/db-test.sh    # migration + RLS (cần Postgres thử nghiệm, xem supabase/tests/README.md)
```

CI (`.github/workflows/ci.yml`) chạy đủ các bước trên cho mọi pull request.

## Thay đổi database

1. Thêm file `supabase/migrations/<yyyymmddHHMMSS>_<tên>.sql`. Dùng `IF NOT EXISTS` để chạy lại không lỗi.
2. Bảng mới: `ENABLE ROW LEVEL SECURITY`, policy cho select, insert, update, delete, và `GRANT` cho `authenticated`.
3. Thêm test vào `supabase/tests/`.
4. Sau khi merge: `supabase db push`. Giao diện phải chạy được cả khi migration chưa áp (không làm màn hình trắng).

## Điểm cần biết

- Email của chủ app được ghi cứng trong migration feedback (`handle_new_feedback`). Đổi chủ app thì phải viết migration mới.
- Sao lưu hằng ngày (`.github/workflows/backup.yml`) chỉ gồm bảng dữ liệu, chưa gồm file trong Storage.
- AI Inbox chưa có bộ đánh giá chất lượng (eval).
