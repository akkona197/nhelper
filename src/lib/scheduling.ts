import { format, startOfWeek, addDays } from "date-fns";

export type Recurrence = "none" | "daily" | "weekly";
export type Priority = "low" | "medium" | "high";

export type TaskRow = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  priority: Priority;
  estimate_minutes: number;
  recurrence: Recurrence;
  recurrence_days: number[];
  start_time: string | null; // "HH:MM:SS"
  recurrence_start_date: string | null;
  recurrence_end_date: string | null;
  deadline: string | null;
  deadline_offset_hours?: number | null; // hạn tương đối cho từng lần (24, 48...)
  reminder_minutes: number | null;
  color: string | null;
  project_id: string | null;
  instructions?: string | null;
};

export type ProjectRow = {
  id: string;
  user_id: string;
  name: string;
  color: string;
};

export type LabelRow = {
  id: string;
  user_id: string;
  name: string;
  color: string;
};

export type TaskLabelRow = {
  task_id: string;
  label_id: string;
};

export type InstanceRow = {
  id: string;
  task_id: string;
  scheduled_date: string;
  scheduled_time: string | null;
  estimate_minutes: number;
  is_done: boolean;
  completed_at: string | null;
  notes: string | null;
};

export const WEEK_STARTS_ON = 1; // Monday

export function getWeekStart(d: Date) {
  return startOfWeek(d, { weekStartsOn: WEEK_STARTS_ON });
}

export function getWeekDays(weekStart: Date) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function fmtDate(d: Date) {
  return format(d, "yyyy-MM-dd");
}

/**
 * Giờ địa phương kèm độ lệch múi giờ, ví dụ "2026-12-24T02:10:00+07:00".
 * Dùng khi cần cho bên khác (AI Inbox) biết "bây giờ" theo đồng hồ của người dùng:
 * toISOString() đổi sang UTC nên lúc 02:10 sáng 24/12 ở Việt Nam sẽ thành 23/12.
 */
export function localIsoWithOffset(d: Date): string {
  const pad = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, "0");
  const offsetMin = -d.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  return (
    `${format(d, "yyyy-MM-dd'T'HH:mm:ss")}` + `${sign}${pad(offsetMin / 60)}:${pad(offsetMin % 60)}`
  );
}

/**
 * Đổi một mốc thời gian bất kỳ (ISO có múi giờ, UTC...) sang chuỗi giờ địa phương
 * "yyyy-MM-ddTHH:mm" mà ô <input type="datetime-local"> hiểu. Sai định dạng thì trả null.
 */
export function toLocalInputValue(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : format(d, "yyyy-MM-dd'T'HH:mm");
}

export function dayLabel(d: Date) {
  return format(d, "EEE");
}

/**
 * Decide whether a recurring task should occur on a given date.
 */
export function taskOccursOn(task: TaskRow, date: Date): boolean {
  if (task.recurrence === "none") return false;
  const dStr = fmtDate(date);
  if (task.recurrence_start_date && dStr < task.recurrence_start_date) return false;
  if (task.recurrence_end_date && dStr > task.recurrence_end_date) return false;
  if (task.recurrence === "daily") return true;
  if (task.recurrence === "weekly") {
    const dow = date.getDay(); // 0 Sun..6 Sat
    return task.recurrence_days?.includes(dow) ?? false;
  }
  return false;
}

export type DayItem = { task: TaskRow; instance?: InstanceRow };

/**
 * Danh sách việc của một ngày. Đây là nơi DUY NHẤT định nghĩa "ngày này có những việc gì":
 * - task lặp lại: xuất hiện nếu taskOccursOn(task, date), kèm instance của đúng ngày đó (nếu có)
 * - task một lần: xuất hiện theo instance được xếp vào ngày đó
 * Kết quả xếp theo giờ (instance.scheduled_time, rồi task.start_time), việc không có giờ nằm cuối.
 * Lịch, Workload và Trang chủ đều phải gọi hàm này, không tự viết lại vòng lặp.
 */
export function itemsForDay(tasks: TaskRow[], instances: InstanceRow[], date: Date): DayItem[] {
  const dStr = fmtDate(date);
  const todays = instances.filter((i) => i.scheduled_date === dStr);
  const instByTask = new Map(todays.map((i) => [i.task_id, i]));
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const items: DayItem[] = [];
  tasks.forEach((task) => {
    if (task.recurrence === "none" || !taskOccursOn(task, date)) return;
    items.push({ task, instance: instByTask.get(task.id) });
  });
  todays.forEach((instance) => {
    const task = taskById.get(instance.task_id);
    if (!task || task.recurrence !== "none") return;
    items.push({ task, instance });
  });
  const timeOf = (it: DayItem) => it.instance?.scheduled_time || it.task.start_time || "99:99";
  return items.sort((a, b) => timeOf(a).localeCompare(timeOf(b)));
}

/** Tổng hợp một ngày: số việc, số việc đã xong, tổng phút ước tính. */
export function summarizeDay(items: DayItem[]): { count: number; done: number; minutes: number } {
  let done = 0;
  let minutes = 0;
  items.forEach(({ task, instance }) => {
    if (instance?.is_done) done += 1;
    minutes += instance?.estimate_minutes ?? task.estimate_minutes;
  });
  return { count: items.length, done, minutes };
}

/** Thứ tự hiển thị các thứ trong tuần (tuần bắt đầu từ thứ Hai). Giá trị là getDay(): 0 = CN. */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/**
 * Đọc danh sách thứ bị ẩn trên lịch từ giá trị đã lưu (chuỗi JSON).
 * Dữ liệu hỏng trả về rỗng. Không bao giờ cho ẩn cả 7 ngày: nếu vậy coi như không ẩn gì.
 */
export function parseHiddenWeekdays(raw: string | null | undefined): number[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean = [...new Set(parsed)]
      .filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= 6)
      .sort((a, b) => a - b);
    return clean.length >= 7 ? [] : clean;
  } catch {
    return [];
  }
}

/** Bỏ các ngày rơi vào thứ bị ẩn. */
export function visibleDays(days: Date[], hiddenWeekdays: number[]): Date[] {
  if (hiddenWeekdays.length === 0) return days;
  return days.filter((d) => !hiddenWeekdays.includes(d.getDay()));
}

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: "Cao",
  medium: "Trung bình",
  low: "Thấp",
};

export const DOW_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Các mốc hạn tương đối có sẵn trong form. */
export const DEADLINE_OFFSETS = [24, 48] as const;

/**
 * Hạn của một lần cụ thể (theo ngày dateStr "yyyy-MM-dd").
 * - Có deadline_offset_hours: ngày đó + giờ bắt đầu (không có giờ → 00:00) + số giờ.
 *   Ví dụ 24h không có giờ bắt đầu = hết ngày đó; 48h = hết ngày hôm sau.
 * - Không có: dùng deadline cố định của task (nếu có).
 */
export function occurrenceDeadline(
  task: Pick<TaskRow, "deadline" | "deadline_offset_hours" | "start_time">,
  dateStr: string,
  scheduledTime?: string | null,
): Date | null {
  if (task.deadline_offset_hours) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const [hh, mm] = (scheduledTime || task.start_time || "00:00").split(":").map(Number);
    const base = new Date(y, m - 1, d, hh, mm, 0, 0);
    return new Date(base.getTime() + task.deadline_offset_hours * 3_600_000);
  }
  return task.deadline ? new Date(task.deadline) : null;
}
