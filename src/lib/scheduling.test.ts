import { describe, expect, it } from "vitest";
import {
  fmtDate,
  getWeekDays,
  getWeekStart,
  itemsForDay,
  localIsoWithOffset,
  occurrenceDeadline,
  parseHiddenWeekdays,
  visibleDays,
  summarizeDay,
  taskOccursOn,
  toLocalInputValue,
  type InstanceRow,
  type TaskRow,
} from "./scheduling";

function task(over: Partial<TaskRow>): TaskRow {
  return {
    id: "t",
    user_id: "u",
    title: "Việc",
    description: null,
    priority: "medium",
    estimate_minutes: 30,
    recurrence: "none",
    recurrence_days: [],
    start_time: null,
    recurrence_start_date: null,
    recurrence_end_date: null,
    deadline: null,
    reminder_minutes: null,
    color: null,
    project_id: null,
    ...over,
  };
}

function inst(over: Partial<InstanceRow>): InstanceRow {
  return {
    id: "i",
    task_id: "t",
    scheduled_date: "2026-12-24",
    scheduled_time: null,
    estimate_minutes: 30,
    is_done: false,
    completed_at: null,
    notes: null,
    ...over,
  };
}

// 24/12/2026 là thứ Năm (getDay() = 4)
const THU = new Date(2026, 11, 24);
const FRI = new Date(2026, 11, 25);

describe("tuần", () => {
  it("bắt đầu từ thứ Hai", () => {
    const days = getWeekDays(getWeekStart(THU));
    expect(days).toHaveLength(7);
    expect(fmtDate(days[0])).toBe("2026-12-21");
    expect(days[0].getDay()).toBe(1);
    expect(fmtDate(days[6])).toBe("2026-12-27");
  });
});

describe("taskOccursOn", () => {
  it("task một lần không tự xuất hiện theo ngày", () => {
    expect(taskOccursOn(task({ recurrence: "none" }), THU)).toBe(false);
  });

  it("task hằng ngày xuất hiện trong khoảng ngày bắt đầu và kết thúc, tính cả hai đầu", () => {
    const t = task({
      recurrence: "daily",
      recurrence_start_date: "2026-12-24",
      recurrence_end_date: "2026-12-25",
    });
    expect(taskOccursOn(t, new Date(2026, 11, 23))).toBe(false);
    expect(taskOccursOn(t, THU)).toBe(true);
    expect(taskOccursOn(t, FRI)).toBe(true);
    expect(taskOccursOn(t, new Date(2026, 11, 26))).toBe(false);
  });

  it("task hằng tuần chỉ xuất hiện đúng thứ đã chọn", () => {
    const t = task({ recurrence: "weekly", recurrence_days: [4] });
    expect(taskOccursOn(t, THU)).toBe(true);
    expect(taskOccursOn(t, FRI)).toBe(false);
  });
});

describe("itemsForDay", () => {
  it("gộp task lặp và task một lần của đúng ngày, kèm instance", () => {
    const daily = task({ id: "daily", recurrence: "daily" });
    const once = task({ id: "once" });
    const other = task({ id: "other" });
    const instances = [
      inst({ id: "i1", task_id: "daily", is_done: true }),
      inst({ id: "i2", task_id: "once" }),
      inst({ id: "i3", task_id: "other", scheduled_date: "2026-12-25" }),
    ];
    const items = itemsForDay([daily, once, other], instances, THU);
    expect(items.map((x) => x.task.id).sort()).toEqual(["daily", "once"]);
    expect(items.find((x) => x.task.id === "daily")?.instance?.id).toBe("i1");
  });

  it("task lặp chưa có instance vẫn xuất hiện", () => {
    const items = itemsForDay([task({ id: "daily", recurrence: "daily" })], [], THU);
    expect(items).toHaveLength(1);
    expect(items[0].instance).toBeUndefined();
  });

  it("bỏ qua instance của task không có trong danh sách (ví dụ đã bị lọc theo dự án)", () => {
    expect(itemsForDay([], [inst({ task_id: "an" })], THU)).toEqual([]);
  });

  it("không lấy instance của task lặp nằm ngoài ngày lặp", () => {
    const weekly = task({ id: "w", recurrence: "weekly", recurrence_days: [1] });
    expect(itemsForDay([weekly], [inst({ task_id: "w" })], THU)).toEqual([]);
  });

  it("xếp theo giờ, giờ của instance ưu tiên hơn giờ của task, việc không giờ nằm cuối", () => {
    const a = task({ id: "a", recurrence: "daily", start_time: "15:00:00" });
    const b = task({ id: "b", recurrence: "daily", start_time: "09:00:00" });
    const c = task({ id: "c" });
    const d = task({ id: "d", recurrence: "daily", start_time: "08:00:00" });
    const instances = [
      inst({ id: "ic", task_id: "c" }),
      inst({ id: "id", task_id: "d", scheduled_time: "20:00:00" }),
    ];
    const order = itemsForDay([a, b, c, d], instances, THU).map((x) => x.task.id);
    expect(order).toEqual(["b", "a", "d", "c"]);
  });
});

describe("summarizeDay", () => {
  it("đếm số việc, số việc xong và tổng phút (ưu tiên phút của instance)", () => {
    const daily = task({ id: "daily", recurrence: "daily", estimate_minutes: 60 });
    const once = task({ id: "once", estimate_minutes: 10 });
    const items = itemsForDay(
      [daily, once],
      [inst({ task_id: "once", estimate_minutes: 45, is_done: true })],
      THU,
    );
    expect(summarizeDay(items)).toEqual({ count: 2, done: 1, minutes: 105 });
  });

  it("ngày trống trả về 0", () => {
    expect(summarizeDay([])).toEqual({ count: 0, done: 0, minutes: 0 });
  });
});

describe("occurrenceDeadline", () => {
  it("hạn tương đối 24h không có giờ bắt đầu = hết ngày đó", () => {
    const d = occurrenceDeadline(
      { deadline: null, deadline_offset_hours: 24, start_time: null },
      "2026-12-24",
    );
    expect(d).toEqual(new Date(2026, 11, 25, 0, 0, 0, 0));
  });

  it("hạn tương đối tính từ giờ của lần đó nếu có", () => {
    const d = occurrenceDeadline(
      { deadline: null, deadline_offset_hours: 48, start_time: "09:00:00" },
      "2026-12-24",
      "14:30:00",
    );
    expect(d).toEqual(new Date(2026, 11, 26, 14, 30, 0, 0));
  });

  it("không có hạn tương đối thì dùng deadline cố định, không có gì thì null", () => {
    const iso = "2026-12-31T10:00:00.000Z";
    expect(
      occurrenceDeadline({ deadline: iso, deadline_offset_hours: null, start_time: null }, "x"),
    ).toEqual(new Date(iso));
    expect(
      occurrenceDeadline({ deadline: null, deadline_offset_hours: null, start_time: null }, "x"),
    ).toBeNull();
  });
});

describe("localIsoWithOffset", () => {
  it("giữ ngày giờ địa phương và ghi độ lệch múi giờ", () => {
    const d = new Date(2026, 11, 24, 2, 10, 5);
    const out = localIsoWithOffset(d);
    expect(out.slice(0, 19)).toBe("2026-12-24T02:10:05");
    expect(out).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
    // đọc lại phải ra đúng thời điểm ban đầu
    expect(new Date(out).getTime()).toBe(d.getTime());
  });
});

describe("toLocalInputValue", () => {
  it("đổi mốc có múi giờ sang giờ địa phương cho ô nhập", () => {
    const d = new Date(2026, 11, 25, 1, 30, 0);
    expect(toLocalInputValue(d.toISOString())).toBe("2026-12-25T01:30");
  });
  it("sai định dạng hoặc rỗng thì trả null", () => {
    expect(toLocalInputValue("khong phai ngay")).toBeNull();
    expect(toLocalInputValue(null)).toBeNull();
    expect(toLocalInputValue("")).toBeNull();
  });
});

describe("ẩn thứ trên lịch", () => {
  it("parseHiddenWeekdays đọc danh sách hợp lệ, bỏ trùng và giá trị lạ", () => {
    expect(parseHiddenWeekdays("[0]")).toEqual([0]);
    expect(parseHiddenWeekdays('[6,0,0,9,-1,1.5,"x"]')).toEqual([0, 6]);
  });
  it("dữ liệu hỏng hoặc rỗng thì không ẩn gì", () => {
    expect(parseHiddenWeekdays(null)).toEqual([]);
    expect(parseHiddenWeekdays("khong phai json")).toEqual([]);
    expect(parseHiddenWeekdays('{"a":1}')).toEqual([]);
  });
  it("không cho ẩn cả 7 ngày", () => {
    expect(parseHiddenWeekdays("[0,1,2,3,4,5,6]")).toEqual([]);
  });
  it("visibleDays bỏ Chủ nhật khỏi một tuần", () => {
    const week = getWeekDays(getWeekStart(new Date(2026, 11, 24)));
    const shown = visibleDays(week, [0]);
    expect(shown).toHaveLength(6);
    expect(shown.every((d) => d.getDay() !== 0)).toBe(true);
    expect(visibleDays(week, [])).toBe(week);
  });
});
