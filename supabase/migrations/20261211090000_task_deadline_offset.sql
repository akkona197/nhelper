-- Deadline tương đối cho task (feedback: task hằng ngày cần hạn 24h/48h cho từng lần).
-- Hạn của mỗi lần = ngày của lần đó + giờ bắt đầu (không có giờ thì tính từ 00:00) + số giờ này.
-- NULL = không dùng hạn tương đối (dùng cột deadline cố định như cũ, hoặc không có hạn).
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS deadline_offset_hours integer
  CHECK (deadline_offset_hours IS NULL OR deadline_offset_hours > 0);
