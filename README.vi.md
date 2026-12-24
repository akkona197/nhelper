<div align="center">

# Master Task

**Ứng dụng quản lý công việc theo lịch tuần, có AI Inbox biến một tin nhắn dán vào thành các task xếp được lên lịch.**

[![CI](https://github.com/akkona197/nhelper/actions/workflows/ci.yml/badge.svg)](https://github.com/akkona197/nhelper/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflare&logoColor=white)

[Bản đang chạy](https://master-task.akkona197.workers.dev) · [English](README.md) · Tiếng Việt

![Lịch xem theo tuần](docs/screenshots/calendar-week.png)

</div>

> Tên repo: `nhelper`. Tên sản phẩm: **Master Task**. Giao diện bằng tiếng Việt. Ảnh minh hoạ dùng dữ liệu mẫu hư cấu.

## Mục lục

- [Bài toán](#bài-toán)
- [Tính năng](#tính-năng)
- [Ảnh minh hoạ](#ảnh-minh-hoạ)
- [Kiến trúc](#kiến-trúc)
- [Cách làm kỹ thuật](#cách-làm-kỹ-thuật)
- [Bảo mật và quyền riêng tư](#bảo-mật-và-quyền-riêng-tư)
- [Các quyết định thiết kế](#các-quyết-định-thiết-kế)
- [Chạy trên máy](#chạy-trên-máy)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Giới hạn hiện tại](#giới-hạn-hiện-tại)
- [Cách sản phẩm được xây](#cách-sản-phẩm-được-xây)

## Bài toán

Trong một nhóm vận hành chăm sóc khách hàng, việc được giao qua tin nhắn: tasklist tuần từ trưởng nhóm, yêu cầu từ nhóm khác, lời nhắc trong nhóm chat. Một tin nhắn thường trộn nhiều đầu việc với nhãn, người phụ trách, đường link và hạn chót viết tự do. Chép tay từng việc vào công cụ quản lý thì chậm và dễ sót.

Master Task xử lý đúng chỗ đó: dán tin nhắn vào, xem các task AI tách ra, thêm những task cần vào lịch.

## Tính năng

| Mảng            | Làm được gì                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Lịch            | Xem theo Ngày, 3 ngày, Tuần, Tháng. Kéo thả task giữa các ngày, vào dự án hoặc nhãn. Chọn được thứ nào hiện trên lịch           |
| Task lặp        | Lặp hằng ngày hoặc theo thứ, có ngày bắt đầu và kết thúc. Mỗi lần lặp được tick xong, dời ngày, ghi chú riêng                   |
| AI Inbox        | Dán tin nhắn hoặc email, nhận danh sách task đề xuất (tiêu đề, mô tả, ưu tiên, thời gian ước tính, deadline), chọn task để thêm |
| Workload        | Tổng giờ ước tính theo tuần, trung bình mỗi ngày làm việc (thứ 2 tới thứ 7), tỷ lệ hoàn thành, biểu đồ theo ngày, xuất CSV      |
| Nhắc việc       | Thông báo trong app và trên trình duyệt trước giờ bắt đầu hoặc deadline, đẩy theo thời gian thực                                |
| Ghi chú         | Ghi chú có định dạng và ảnh cho từng task (Tiptap), cùng bảng ghim giấy note kéo thả                                            |
| Trang chủ       | Lời chào kèm số việc hôm nay, tiến độ trong ngày và một câu động viên đổi được                                                  |
| Vòng feedback   | Người dùng gửi lỗi và ý tưởng ngay trong app. Trigger trong database biến mỗi góp ý thành một task trên lịch của chủ app        |
| Dữ liệu sử dụng | Chỉ ghi khi người dùng đồng ý, không ghi nội dung, có nút bật tắt và nút xoá. Xem [docs/DATA.md](docs/DATA.md)                  |
| Điện thoại      | Thanh bên tự thu gọn, bố cục đã kiểm ở chiều ngang 390 px                                                                       |

## Ảnh minh hoạ

|                      Workload                       |                                Trang chủ trên điện thoại                                 |
| :-------------------------------------------------: | :--------------------------------------------------------------------------------------: |
| ![Màn hình Workload](docs/screenshots/workload.png) | <img src="docs/screenshots/home-mobile.png" width="260" alt="Trang chủ trên điện thoại"> |

## Kiến trúc

```mermaid
flowchart LR
  B["Trình duyệt<br/>React 19 + TanStack Start"] --> W["Cloudflare Workers<br/>hosting + SSR"]
  B --> S[("Supabase<br/>Postgres + RLS, Auth,<br/>Storage, Realtime")]
  B --> F["Edge Function<br/>parse-tasks"]
  F --> C["Claude API<br/>structured outputs"]
  G["GitHub Actions"] -->|"CI: kiểu, lint, test, build,<br/>migration + test RLS"| R["Pull request"]
  G -->|"sao lưu mã hoá hằng ngày"| S
```

- **Mô hình dữ liệu.** `tasks` lưu định nghĩa việc, `task_instances` lưu mỗi lần xuất hiện một dòng. Task lặp được tách theo từng ngày, nên tick xong hay dời một lần không ảnh hưởng các lần khác.
- **Một nguồn duy nhất cho logic lịch.** "Ngày này có những việc gì" chỉ được định nghĩa một chỗ trong [`src/lib/scheduling.ts`](src/lib/scheduling.ts). Lịch, Workload và Trang chủ dùng chung.
- **Phân quyền nằm trong database.** Mọi bảng trong schema `public` đều bật Row Level Security. Mỗi người chỉ đọc và ghi được dòng có `user_id` của chính mình.

## Cách làm kỹ thuật

| Việc                         | Được bảo đảm bằng cách nào                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| CI                           | Mỗi pull request chạy kiểm kiểu, ESLint, unit test và build production                                                             |
| Unit test                    | Quy tắc lịch, lời báo lỗi và phần lọc dữ liệu sử dụng là hàm thuần, có test bằng Vitest                                            |
| Test database                | CI áp toàn bộ migration vào một Postgres trống, rồi kiểm mọi bảng có RLS và người này không đọc, không sửa được dòng của người kia |
| Migration                    | Thay đổi schema là các file SQL chỉ thêm, không sửa file cũ, trong [`supabase/migrations`](supabase/migrations)                    |
| Chịu lỗi                     | Giao diện vẫn chạy khi một migration mới chưa được áp                                                                              |
| Sao lưu                      | GitHub Action hằng ngày xuất từng bảng theo trang, đối chiếu số dòng với server, rồi lưu bản mã hoá AES-256                        |
| Hướng dẫn cho người sửa code | [`CLAUDE.md`](CLAUDE.md) có bản đồ thư mục và các luật để các phần không chạm vào nhau                                             |

## Bảo mật và quyền riêng tư

- **Mọi bảng đều bật Row Level Security**, được kiểm trong CI bằng [`supabase/tests/rls.test.sql`](supabase/tests/rls.test.sql).
- **HTML do người dùng nhập được làm sạch** bằng DOMPurify trước khi hiển thị ([`src/lib/sanitize.ts`](src/lib/sanitize.ts)).
- **Function AI yêu cầu người dùng đã đăng nhập** (`verify_jwt = true`), giới hạn đầu vào 8.000 ký tự và kiểm mốc thời gian từ trình duyệt trước khi đưa vào prompt. Chi tiết lỗi của nhà cung cấp AI chỉ nằm trong log server.
- **Feedback được giới hạn ngay trong database**: mỗi tài khoản 10 lần trong 24 giờ, email người gửi lấy từ phiên đăng nhập chứ không lấy từ dữ liệu gửi lên.
- **Khoá bí mật không tới trình duyệt.** Trình duyệt chỉ dùng publishable key. Khoá Anthropic nằm trong secret của Edge Function.
- **Dữ liệu sử dụng chỉ ghi khi có đồng ý.** Policy RLS từ chối mọi sự kiện của người chưa đồng ý. Sự kiện không chứa tiêu đề, mô tả hay ghi chú, và người dùng tự xoá được dữ liệu của mình. Chi tiết trong [docs/DATA.md](docs/DATA.md).

## Các quyết định thiết kế

**Chọn nhà cung cấp và model AI.** AI Inbox đổi nhà cung cấp nhiều lần trong thời gian ngắn, mỗi lần đổi đều do một ràng buộc cụ thể:

1. Bắt đầu bằng dịch vụ AI đi kèm công cụ no-code ban đầu.
2. Chuyển function `parse-tasks` sang Google Gemini để tự nắm phần tích hợp.
3. Thêm cơ chế xoay vòng nhiều model Gemini khi từng model chạm giới hạn miễn phí.
4. Chuyển sang Cloudflare Workers AI khi gói miễn phí của Gemini không còn dùng được ở khu vực triển khai.
5. Thử Llama 3.1 8B làm model chính để nhanh hơn, 70B làm dự phòng.
6. Chốt Llama 3.3 70B fp8-fast làm chính và 8B dự phòng, kèm prompt chặt hơn, vì chất lượng gom tách task quan trọng hơn tốc độ.
7. Chuyển sang Claude API (Anthropic Messages API) với Claude Haiku 5.5 và structured outputs, để JSON schema do API bảo đảm chứ không chỉ dựa vào prompt. Model đặt qua biến `ANTHROPIC_MODEL` (mặc định `claude-haiku-5-5`), đổi được mà không sửa code.

**Đầu ra có cấu trúc thay vì tự đọc văn bản.** Request truyền JSON schema qua `output_config.format`, mọi trường đều bắt buộc và `additionalProperties: false`. Phía trình duyệt vẫn xử lý phòng thủ: deadline AI trả sai định dạng được coi là "không có deadline" thay vì gây lỗi.

**Quy tắc gom tách trong prompt.** Lỗi hay gặp nhất là tách một đầu việc thành nhiều task vì nó viết trên nhiều dòng, hoặc biến các dòng nhãn ("Kênh:", "PIC:", tiêu đề tuần) thành task. Prompt nêu rõ quy tắc gom tách và có một ví dụ mẫu.

**Giờ địa phương, không dùng UTC.** Trình duyệt gửi giờ địa phương kèm độ lệch múi giờ, function cho model biết thứ trong tuần và múi giờ. Deadline được đổi về giờ địa phương ngay khi nhận, nên "ngày mai" và "thứ 6 5 giờ chiều" rơi đúng ngày với người dùng ở UTC+7.

**Chống nhắc trùng.** Nhắc việc được kiểm mỗi phút trên trình duyệt. Mở nhiều tab hoặc tải lại trang có thể ghi trùng một lời nhắc. Trình duyệt kiểm database trước khi ghi và lọc trùng khi tải.

**Đồng ý được database bảo đảm.** Phần ghi dữ liệu sử dụng có thể chỉ chặn ở giao diện. Đặt điều kiện đồng ý vào policy RLS nghĩa là một trình duyệt bị sửa cũng không ghi được sự kiện cho người chưa đồng ý.

**Làm chủ dữ liệu và sao lưu.** App đã chuyển từ hosting và database của công cụ no-code sang Cloudflare Workers và project Supabase riêng. Vì repo công khai, bản xuất hằng ngày được mã hoá trước khi lưu thành artifact (giữ 90 ngày).

## Chạy trên máy

Cần Node.js 22 trở lên và một project Supabase.

```bash
git clone https://github.com/akkona197/nhelper.git
cd nhelper
cp .env.example .env   # điền URL Supabase và publishable key
npm install
npm run dev
```

Áp schema bằng Supabase CLI:

```bash
supabase link --project-ref <project-id>
supabase db push
```

Deploy function AI:

```bash
supabase secrets set ANTHROPIC_API_KEY=<anthropic-api-key>
# tuỳ chọn: đổi model (mặc định claude-haiku-5-5)
# supabase secrets set ANTHROPIC_MODEL=<model-id>
supabase functions deploy parse-tasks
```

### Biến môi trường

| Biến                            | Dùng cho                                |
| ------------------------------- | --------------------------------------- |
| `VITE_SUPABASE_URL`             | URL project Supabase (phía trình duyệt) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key (phía trình duyệt)      |
| `VITE_SUPABASE_PROJECT_ID`      | ID project Supabase (phía trình duyệt)  |
| `SUPABASE_URL`                  | URL project Supabase (phía server)      |
| `SUPABASE_PUBLISHABLE_KEY`      | Publishable key (phía server)           |
| `SUPABASE_PROJECT_ID`           | ID project Supabase (phía server)       |

Chỉ đặt publishable key trong `.env`. Không đưa service role key vào repo.

### Các lệnh

| Lệnh                   | Làm gì                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Chạy bản phát triển                                                                                                  |
| `npm run build`        | Build production                                                                                                     |
| `npm test`             | Unit test (Vitest)                                                                                                   |
| `npm run lint`         | ESLint                                                                                                               |
| `npx tsc --noEmit`     | Kiểm kiểu                                                                                                            |
| `./scripts/db-test.sh` | Áp toàn bộ migration vào một Postgres thử nghiệm rồi chạy test RLS và trigger ([chi tiết](supabase/tests/README.md)) |

### Triển khai

Merge vào `main` thì Cloudflare Workers tự deploy. Migration database và Edge Function được deploy tay bằng hai lệnh Supabase ở trên.

### Sao lưu

Workflow sao lưu chạy lúc 00:00 giờ Việt Nam hằng ngày và cần ba secret của repo: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_PASSPHRASE`. Giải mã một bản sao lưu:

```bash
gpg -d backup-YYYY-MM-DD.json.gpg > backup.json
```

## Cấu trúc thư mục

```
src/
  lib/                    Quy tắc nghiệp vụ viết thành hàm thuần, có unit test
  routes/                 Mỗi file một màn hình (TanStack Router)
  components/             Thành phần dùng chung (ui/ là shadcn)
  context/  hooks/        Đăng nhập, tuỳ chọn giao diện, nhắc việc, đồng ý ghi dữ liệu
  integrations/supabase/  Client và kiểu dữ liệu sinh tự động
supabase/
  migrations/             Schema, policy RLS, trigger
  functions/parse-tasks/  Edge Function của AI Inbox
  tests/                  Test RLS và trigger chạy trong CI
scripts/                  Chạy test database, xuất bản sao lưu
docs/                     Chính sách và từ điển dữ liệu sử dụng
.github/workflows/        CI và sao lưu hằng ngày
```

**Công nghệ:** TanStack Start, TanStack Router, React 19, TypeScript, Vite 7, Tailwind CSS 4, shadcn/ui, Tiptap, Recharts, Vitest, Supabase (Postgres, Auth, Storage, Realtime, Edge Functions), Cloudflare Workers, Claude API.

## Giới hạn hiện tại

- AI Inbox chưa có bộ đánh giá (eval). Model được chọn bằng thử tay, chưa đo độ chính xác, độ trễ hay chi phí.
- Trang đăng nhập chưa có luồng quên mật khẩu.
- Migration feedback ghi cứng email chủ app. Đổi email này trước khi dùng lại schema.
- Sao lưu chỉ gồm bảng dữ liệu, chưa gồm file trong Storage.
- Migration và Edge Function được deploy tay, chưa chạy từ CI.
- Repo chưa có kiểm thử đầu cuối trên trình duyệt.
- Giao diện chỉ có tiếng Việt.

## Cách sản phẩm được xây

Tôi phụ trách phần xác định bài toán, yêu cầu và các quyết định thiết kế ở trên. Code được viết cùng trợ lý AI lập trình (ban đầu là công cụ no-code, sau đó là Claude).

## Tác giả

**Phan Nguyễn Yến Nhi**, QA Team Lead trong vận hành chăm sóc khách hàng, xây công cụ cho các nhóm CX.
[LinkedIn](https://www.linkedin.com/in/nhiphan197/) · [GitHub](https://github.com/akkona197)
