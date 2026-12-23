-- Kiểm trigger feedback_guard: ép email người gửi, giới hạn độ dài, giới hạn 10 feedback/24h.
-- Chạy trên database thử nghiệm (xem supabase/tests/README.md), không chạy trên database thật.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'akkona197@gmail.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'ban@example.com');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims =
  '{"sub":"00000000-0000-0000-0000-0000000000b2","email":"ban@example.com"}';

-- 1. Email giả mạo bị thay bằng email của phiên đăng nhập
INSERT INTO public.feedback (user_id, reporter_name, reporter_email, kind, message)
VALUES ('00000000-0000-0000-0000-0000000000b2', 'Bạn', 'sep@congty.vn', 'bug', 'Lỗi thử nghiệm');

DO $$
DECLARE e text;
BEGIN
  SELECT reporter_email INTO e FROM public.feedback LIMIT 1;
  IF e IS DISTINCT FROM 'ban@example.com' THEN
    RAISE EXCEPTION 'FAIL: reporter_email = %, mong đợi ban@example.com', e;
  END IF;
END $$;

-- 2. Không gửi thay người khác được (RLS)
DO $$
BEGIN
  INSERT INTO public.feedback (user_id, kind, message)
  VALUES ('00000000-0000-0000-0000-0000000000a1', 'bug', 'giả danh');
  RAISE EXCEPTION 'FAIL: chèn feedback với user_id của người khác mà không bị chặn';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- 3. Nội dung quá dài và loại không hợp lệ bị từ chối
DO $$
BEGIN
  INSERT INTO public.feedback (user_id, kind, message)
  VALUES ('00000000-0000-0000-0000-0000000000b2', 'bug', repeat('a', 5001));
  RAISE EXCEPTION 'FAIL: nội dung 5001 ký tự không bị chặn';
EXCEPTION WHEN check_violation THEN NULL;
END $$;

DO $$
BEGIN
  INSERT INTO public.feedback (user_id, kind, message)
  VALUES ('00000000-0000-0000-0000-0000000000b2', 'hack', 'x');
  RAISE EXCEPTION 'FAIL: loại feedback lạ không bị chặn';
EXCEPTION WHEN check_violation THEN NULL;
END $$;

-- 4. Feedback thứ 11 trong 24 giờ bị chặn (đã có 1, thêm 9 là đủ 10)
INSERT INTO public.feedback (user_id, kind, message)
SELECT '00000000-0000-0000-0000-0000000000b2', 'idea', 'góp ý ' || g FROM generate_series(1, 9) g;

DO $$
BEGIN
  INSERT INTO public.feedback (user_id, kind, message)
  VALUES ('00000000-0000-0000-0000-0000000000b2', 'idea', 'thứ 11');
  RAISE EXCEPTION 'FAIL: feedback thứ 11 không bị chặn';
EXCEPTION WHEN sqlstate 'P0001' THEN
  IF SQLERRM NOT LIKE '%24 giờ%' THEN RAISE; END IF;
END $$;

-- 5. Owner vẫn nhận đủ 10 task từ 10 feedback hợp lệ
RESET ROLE;
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.tasks
  WHERE user_id = '00000000-0000-0000-0000-0000000000a1';
  IF n <> 10 THEN RAISE EXCEPTION 'FAIL: owner có % task từ feedback, mong đợi 10', n; END IF;
END $$;

ROLLBACK;
