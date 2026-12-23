# Dữ liệu sử dụng của Master Task

Mục đích: biết người dùng thật sự dùng tính năng nào, lúc nào, để quyết định nâng cấp bằng số liệu thay vì phỏng đoán. Giá trị của dữ liệu này tăng theo thời gian, nên bảng được thiết kế chỉ thêm, không sửa.

## Chính sách (là một phần kiến trúc, database tự áp)

1. **Phải có đồng ý.** App hỏi một lần. Chưa bấm "Đồng ý" thì không ghi gì. Policy RLS trên `usage_events` chặn mọi dòng của người có `profiles.usage_consent` khác `true`, kể cả khi trình duyệt cố gửi.
2. **Không ghi nội dung.** Không tiêu đề, mô tả, ghi chú, nội dung dán vào AI Inbox, email. `cleanProps` (`src/lib/analytics.ts`) chỉ nhận số, boolean, chuỗi tối đa 40 ký tự, tối đa 8 thuộc tính. Database giới hạn `props` 1 KB.
3. **Người dùng kiểm soát.** Hồ sơ > Dữ liệu sử dụng: bật tắt, xem số dòng đã ghi, xoá toàn bộ dữ liệu của mình.
4. **Không sửa lịch sử.** Không ai có quyền UPDATE trên `usage_events`.
5. **Chủ app đọc toàn bộ** chỉ qua SQL editor của Supabase (hoặc service role ở server). Không có đường nào từ trình duyệt đọc dữ liệu của người khác.

## Cấu trúc một dòng

| Cột          | Ý nghĩa                                      |
| ------------ | -------------------------------------------- |
| `user_id`    | Người dùng                                   |
| `session_id` | Một lần mở tab (lưu trong sessionStorage)    |
| `event`      | Tên sự kiện, xem bảng dưới                   |
| `screen`     | Đường dẫn màn hình lúc xảy ra, ví dụ `/lich` |
| `props`      | Thuộc tính ngắn của sự kiện                  |
| `client_ts`  | Giờ trên máy người dùng                      |
| `created_at` | Giờ server nhận                              |

## Từ điển sự kiện

| Sự kiện            | Khi nào                          | Thuộc tính                                                                                                                         |
| ------------------ | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `session_start`    | Mở app khi đã đồng ý             | `viewport` (mobile, tablet, desktop), `tz_offset_min`                                                                              |
| `screen_view`      | Mỗi lần đổi màn hình             | (màn hình nằm ở cột `screen`)                                                                                                      |
| `task_created`     | Tạo việc mới                     | `source` (form, inbox), `recurrence`, `priority`, `estimate_minutes`, `has_deadline`, `has_reminder`, `has_project`, `label_count` |
| `task_done`        | Tick xong một việc               | `recurrence`, `priority`                                                                                                           |
| `task_undone`      | Bỏ tick                          | `recurrence`, `priority`                                                                                                           |
| `inbox_parsed`     | AI Inbox trả kết quả             | `chars` (độ dài đoạn dán), `task_count`                                                                                            |
| `inbox_task_added` | Thêm một đề xuất của AI vào lịch | `priority`, `has_deadline`                                                                                                         |
| `feedback_sent`    | Gửi góp ý                        | `kind`                                                                                                                             |
| `weekdays_hidden`  | Đổi các thứ hiện trên lịch       | `hidden_count`, `sunday_hidden`                                                                                                    |

Thêm sự kiện mới: thêm tên vào kiểu `UsageEvent` trong `src/lib/analytics.ts`, gọi `track(...)`, rồi thêm một dòng vào bảng này. Tên sự kiện dạng `chu_thuong_gach_duoi`.

## Câu hỏi mẫu (chạy trong SQL editor của Supabase)

Tính năng nào được dùng, theo tuần:

```sql
select date_trunc('week', created_at at time zone 'Asia/Ho_Chi_Minh')::date as tuan,
       screen, count(distinct user_id) as nguoi_dung, count(*) as luot
from usage_events where event = 'screen_view'
group by 1, 2 order by 1 desc, 4 desc;
```

Người dùng quay lại (số ngày có dùng trong 28 ngày gần nhất):

```sql
select user_id, count(distinct (created_at at time zone 'Asia/Ho_Chi_Minh')::date) as so_ngay_dung
from usage_events where created_at > now() - interval '28 days'
group by 1 order by 2 desc;
```

Tỷ lệ đề xuất của AI Inbox được dùng:

```sql
select sum((props->>'task_count')::int) filter (where event = 'inbox_parsed') as de_xuat,
       count(*) filter (where event = 'inbox_task_added') as duoc_them
from usage_events;
```

Giờ trong ngày người dùng hoàn thành việc:

```sql
select extract(hour from client_ts at time zone 'Asia/Ho_Chi_Minh') as gio, count(*)
from usage_events where event = 'task_done' group by 1 order by 1;
```

Bảng tổng hợp sẵn theo ngày: `select * from usage_daily order by day desc;`

## Giới hạn cần biết khi đọc số

- Chỉ có dữ liệu của người đã đồng ý, nên số liệu không đại diện cho toàn bộ người dùng (selection bias).
- Sự kiện gửi theo lô 5 giây một lần. Phần chưa gửi được giữ trong tab và gửi tiếp sau khi tải lại trang, mỗi sự kiện có `id` riêng nên gửi lại không tạo dòng trùng. Đóng hẳn tab trong vòng 5 giây sau thao tác thì các sự kiện cuối bị mất.
- `client_ts` theo đồng hồ máy người dùng, có thể lệch. Dùng `created_at` khi cần thứ tự chắc chắn.
- Dữ liệu có từ ngày áp migration, không có lịch sử trước đó. Lịch sử việc đã làm vẫn nằm trong `tasks` và `task_instances`.
