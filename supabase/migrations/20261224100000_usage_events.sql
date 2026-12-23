-- Dữ liệu sử dụng: ghi lại HÀNH TRÌNH dùng sản phẩm (mở màn hình nào, tạo việc, xong việc)
-- để biết tính năng nào có ích và nâng cấp đúng chỗ.
-- Nguyên tắc:
--   1. Chỉ ghi khi người dùng đã đồng ý (profiles.usage_consent = true). Database tự chặn, không tin trình duyệt.
--   2. Không ghi nội dung: không tiêu đề, mô tả, ghi chú, email. Chỉ tên sự kiện và vài thuộc tính ngắn.
--   3. Người dùng xem và xoá được dữ liệu của chính mình.
--   4. Chỉ thêm, không sửa: sự kiện đã ghi không cập nhật được.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS usage_consent boolean,          -- NULL = chưa hỏi
  ADD COLUMN IF NOT EXISTS usage_consent_at timestamptz;

CREATE TABLE IF NOT EXISTS public.usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,                                -- một lần mở tab
  event text NOT NULL CHECK (event ~ '^[a-z][a-z0-9_]{1,47}$'),
  screen text CHECK (screen IS NULL OR char_length(screen) <= 64),
  props jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(props) = 'object' AND pg_column_size(props) <= 1024),
  client_ts timestamptz NOT NULL,                          -- giờ trên máy người dùng
  created_at timestamptz NOT NULL DEFAULT now()            -- giờ server nhận
);

CREATE INDEX IF NOT EXISTS idx_usage_events_user_time ON public.usage_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_events_event_time ON public.usage_events (event, created_at DESC);

-- Supabase mặc định cấp mọi quyền trên bảng mới cho anon và authenticated.
-- Thu lại trước, rồi chỉ cấp đúng ba quyền cần: xem, thêm, xoá. Không ai sửa được sự kiện.
REVOKE ALL ON public.usage_events FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.usage_events TO authenticated;
GRANT ALL ON public.usage_events TO service_role;
ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ue insert own with consent" ON public.usage_events;
CREATE POLICY "ue insert own with consent" ON public.usage_events
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid() AND p.usage_consent IS TRUE
    )
  );

DROP POLICY IF EXISTS "ue select own" ON public.usage_events;
CREATE POLICY "ue select own" ON public.usage_events
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "ue delete own" ON public.usage_events;
CREATE POLICY "ue delete own" ON public.usage_events
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Bảng tổng hợp theo ngày để phân tích. security_invoker: người dùng thường chỉ thấy
-- dòng của mình (RLS vẫn áp), chủ app xem toàn bộ qua SQL editor của Supabase.
CREATE OR REPLACE VIEW public.usage_daily
WITH (security_invoker = true) AS
SELECT
  (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
  event,
  screen,
  count(*) AS events,
  count(DISTINCT user_id) AS users,
  count(DISTINCT session_id) AS sessions
FROM public.usage_events
GROUP BY 1, 2, 3;

GRANT SELECT ON public.usage_daily TO authenticated;
