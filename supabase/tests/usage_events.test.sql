-- Kiểm bảng usage_events: chỉ ghi khi đã đồng ý, không sửa được, người này không thấy của người kia.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000000c1', 'c1@example.com'),
  ('00000000-0000-0000-0000-0000000000c2', 'c2@example.com');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"c1@example.com"}';

-- 1. Chưa đồng ý (usage_consent NULL) thì không ghi được
DO $$
BEGIN
  INSERT INTO public.usage_events (user_id, session_id, event, client_ts)
  VALUES ('00000000-0000-0000-0000-0000000000c1', gen_random_uuid(), 'screen_view', now());
  RAISE EXCEPTION 'FAIL: ghi được sự kiện khi chưa đồng ý';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- 2. Từ chối (false) cũng không ghi được
UPDATE public.profiles SET usage_consent = false WHERE user_id = '00000000-0000-0000-0000-0000000000c1';
DO $$
BEGIN
  INSERT INTO public.usage_events (user_id, session_id, event, client_ts)
  VALUES ('00000000-0000-0000-0000-0000000000c1', gen_random_uuid(), 'screen_view', now());
  RAISE EXCEPTION 'FAIL: ghi được sự kiện khi đã từ chối';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- 3. Đồng ý thì ghi được
UPDATE public.profiles SET usage_consent = true WHERE user_id = '00000000-0000-0000-0000-0000000000c1';
INSERT INTO public.usage_events (user_id, session_id, event, screen, props, client_ts)
VALUES ('00000000-0000-0000-0000-0000000000c1', gen_random_uuid(), 'task_created', '/lich',
        '{"recurrence":"daily"}', now());

-- 3b. Gửi lại cùng id (trình duyệt gửi lại sau khi tải trang): bỏ qua, không lỗi, không trùng
INSERT INTO public.usage_events (id, user_id, session_id, event, client_ts)
VALUES ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', gen_random_uuid(), 'task_done', now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.usage_events (id, user_id, session_id, event, client_ts)
VALUES ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', gen_random_uuid(), 'task_done', now())
ON CONFLICT (id) DO NOTHING;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.usage_events WHERE event = 'task_done') <> 1 THEN
    RAISE EXCEPTION 'FAIL: gửi lại cùng id tạo dòng trùng';
  END IF;
  DELETE FROM public.usage_events WHERE event = 'task_done';
END $$;

-- 4. Không ghi đứng tên người khác
DO $$
BEGIN
  INSERT INTO public.usage_events (user_id, session_id, event, client_ts)
  VALUES ('00000000-0000-0000-0000-0000000000c2', gen_random_uuid(), 'screen_view', now());
  RAISE EXCEPTION 'FAIL: ghi được sự kiện đứng tên người khác';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- 5. Tên sự kiện lạ và props quá lớn bị từ chối
DO $$
BEGIN
  INSERT INTO public.usage_events (user_id, session_id, event, client_ts)
  VALUES ('00000000-0000-0000-0000-0000000000c1', gen_random_uuid(), 'Tên Lạ!', now());
  RAISE EXCEPTION 'FAIL: tên sự kiện không hợp lệ không bị chặn';
EXCEPTION WHEN check_violation THEN NULL;
END $$;

DO $$
BEGIN
  INSERT INTO public.usage_events (user_id, session_id, event, props, client_ts)
  VALUES ('00000000-0000-0000-0000-0000000000c1', gen_random_uuid(), 'screen_view',
          jsonb_build_object('x', (SELECT string_agg(md5(g::text), '') FROM generate_series(1, 200) g)), now());
  RAISE EXCEPTION 'FAIL: props quá lớn không bị chặn';
EXCEPTION WHEN check_violation THEN NULL;
END $$;

-- 6. Không sửa được sự kiện đã ghi (không có quyền UPDATE)
DO $$
BEGIN
  UPDATE public.usage_events SET event = 'screen_view';
  RAISE EXCEPTION 'FAIL: sửa được sự kiện đã ghi';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- 7. Người khác không thấy, không xoá được; bảng tổng hợp cũng chỉ thấy của mình
SET LOCAL request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","email":"c2@example.com"}';
DO $$
DECLARE n bigint;
BEGIN
  SELECT count(*) INTO n FROM public.usage_events;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL: người khác đọc được % sự kiện', n; END IF;
  SELECT count(*) INTO n FROM public.usage_daily;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL: người khác thấy % dòng trong usage_daily', n; END IF;
  DELETE FROM public.usage_events;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL: người khác xoá được sự kiện'; END IF;
END $$;

-- 8. Chủ dữ liệu xem và xoá được dữ liệu của mình
SET LOCAL request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"c1@example.com"}';
DO $$
DECLARE n bigint;
BEGIN
  SELECT count(*) INTO n FROM public.usage_events;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL: chủ dữ liệu thấy % sự kiện, mong đợi 1', n; END IF;
  DELETE FROM public.usage_events;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL: chủ dữ liệu không xoá được dữ liệu của mình'; END IF;
END $$;

ROLLBACK;
