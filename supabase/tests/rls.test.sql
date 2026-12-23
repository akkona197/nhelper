-- Kiểm nền bảo mật dữ liệu: mọi bảng public phải bật RLS và người này không đụng được dữ liệu người kia.
-- Thêm bảng mới mà quên bật RLS hoặc quên policy thì test này thất bại.
BEGIN;

-- 1. Mọi bảng trong schema public đều bật RLS
DO $$
DECLARE missing text;
BEGIN
  SELECT string_agg(c.relname, ', ') INTO missing
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity;
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: bảng chưa bật RLS: %', missing;
  END IF;
END $$;

-- 2. Mọi bảng public có cột user_id đều có ít nhất một policy
DO $$
DECLARE missing text;
BEGIN
  SELECT string_agg(c.relname, ', ') INTO missing
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
    AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid);
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: bảng bật RLS nhưng không có policy (không ai đọc ghi được): %', missing;
  END IF;
END $$;

-- Dữ liệu mẫu: A và B, mỗi người một task
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');

-- trigger handle_new_user phải tự tạo profile
DO $$
BEGIN
  IF (SELECT count(*) FROM public.profiles) <> 2 THEN
    RAISE EXCEPTION 'FAIL: đăng ký không tự tạo profile';
  END IF;
END $$;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","email":"a@example.com"}';
INSERT INTO public.tasks (id, user_id, title) VALUES
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Việc của A');
INSERT INTO public.task_instances (user_id, task_id, scheduled_date) VALUES
  ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '2026-12-24');
INSERT INTO public.projects (user_id, name) VALUES ('00000000-0000-0000-0000-00000000000a', 'Dự án A');
INSERT INTO public.labels (user_id, name) VALUES ('00000000-0000-0000-0000-00000000000a', 'Nhãn A');
INSERT INTO public.board_notes (user_id, body) VALUES ('00000000-0000-0000-0000-00000000000a', 'Note A');
INSERT INTO public.task_notes (user_id, task_id, body) VALUES
  ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Ghi chú A');
INSERT INTO public.notifications (user_id, title) VALUES ('00000000-0000-0000-0000-00000000000a', 'Nhắc A');

-- 3. B không đọc, sửa, xoá được dữ liệu của A ở bất kỳ bảng nào
SET LOCAL request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","email":"b@example.com"}';
DO $$
DECLARE
  t text;
  n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY['tasks','task_instances','projects','labels','board_notes','task_notes','notifications']
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
    IF n <> 0 THEN RAISE EXCEPTION 'FAIL: B đọc được % dòng của A trong bảng %', n, t; END IF;
    EXECUTE format('WITH d AS (DELETE FROM public.%I RETURNING 1) SELECT count(*) FROM d', t) INTO n;
    IF n <> 0 THEN RAISE EXCEPTION 'FAIL: B xoá được dữ liệu của A trong bảng %', t; END IF;
  END LOOP;

  UPDATE public.tasks SET title = 'bị sửa';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL: B sửa được task của A'; END IF;

  SELECT count(*) INTO n FROM public.profiles;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL: B thấy % profile, mong đợi chỉ thấy của mình', n; END IF;
END $$;

-- 4. B không tạo được dữ liệu đứng tên A
DO $$
BEGIN
  INSERT INTO public.tasks (user_id, title) VALUES ('00000000-0000-0000-0000-00000000000a', 'giả danh');
  RAISE EXCEPTION 'FAIL: B tạo được task đứng tên A';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- 5. Người chưa đăng nhập không đọc được gì
SET LOCAL ROLE anon;
SET LOCAL request.jwt.claims = '';
DO $$
DECLARE
  t text;
  n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY['tasks','task_instances','projects','labels','board_notes','task_notes','notifications','profiles']
  LOOP
    BEGIN
      EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
    EXCEPTION WHEN insufficient_privilege THEN n := 0;
    END;
    IF n <> 0 THEN RAISE EXCEPTION 'FAIL: khách chưa đăng nhập đọc được bảng %', t; END IF;
  END LOOP;
END $$;

-- 6. Dữ liệu của A còn nguyên sau các lần thử của B
RESET ROLE;
DO $$
BEGIN
  IF (SELECT title FROM public.tasks WHERE id = '10000000-0000-0000-0000-00000000000a') <> 'Việc của A' THEN
    RAISE EXCEPTION 'FAIL: task của A bị thay đổi';
  END IF;
END $$;

ROLLBACK;
