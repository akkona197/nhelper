-- Feedback: chặn spam và giả mạo người gửi.
-- Mỗi feedback tự sinh 1 task + 1 lịch + 1 thông báo trong tài khoản owner (trigger
-- handle_new_feedback). Đăng ký tài khoản đang mở, nên cần giới hạn ở tầng database:
--   1. Giới hạn độ dài và loại feedback.
--   2. Email người gửi lấy từ phiên đăng nhập, không tin giá trị trình duyệt gửi lên.
--   3. Mỗi tài khoản tối đa 10 feedback trong 24 giờ.

-- NOT VALID: chỉ áp cho dòng mới, không làm migration hỏng vì dữ liệu cũ.
ALTER TABLE public.feedback
  ADD CONSTRAINT feedback_message_len
    CHECK (char_length(message) BETWEEN 1 AND 5000) NOT VALID,
  ADD CONSTRAINT feedback_name_len
    CHECK (reporter_name IS NULL OR char_length(reporter_name) <= 100) NOT VALID,
  ADD CONSTRAINT feedback_kind_valid
    CHECK (kind IN ('bug', 'idea', 'other')) NOT VALID;

CREATE INDEX IF NOT EXISTS idx_feedback_user_created
  ON public.feedback (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.feedback_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recent integer;
BEGIN
  -- Chỉ áp cho người dùng đăng nhập; service_role (auth.uid() rỗng) được bỏ qua.
  IF auth.uid() IS NULL THEN
    RETURN new;
  END IF;

  new.reporter_email := auth.jwt() ->> 'email';

  SELECT count(*) INTO recent
  FROM public.feedback
  WHERE user_id = auth.uid()
    AND created_at > now() - interval '24 hours';

  IF recent >= 10 THEN
    RAISE EXCEPTION 'Bạn đã gửi 10 góp ý trong 24 giờ qua. Hãy quay lại vào ngày mai nhé.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN new;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.feedback_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS feedback_guard_before_insert ON public.feedback;
CREATE TRIGGER feedback_guard_before_insert
  BEFORE INSERT ON public.feedback
  FOR EACH ROW EXECUTE FUNCTION public.feedback_guard();
