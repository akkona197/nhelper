import { describe, expect, it } from "vitest";
import { cleanProps, screenOf } from "./analytics";

describe("cleanProps", () => {
  it("giữ số, boolean và chuỗi ngắn", () => {
    expect(cleanProps({ recurrence: "daily", estimate: 30, has_deadline: false })).toEqual({
      recurrence: "daily",
      estimate: 30,
      has_deadline: false,
    });
  });

  it("cắt chuỗi dài còn 40 ký tự để nội dung người dùng không lọt vào", () => {
    const out = cleanProps({ note: "a".repeat(200) });
    expect((out.note as string).length).toBe(40);
  });

  it("bỏ null, undefined, chuỗi rỗng, số không hợp lệ, object và tên khoá lạ", () => {
    const props = {
      a: null,
      b: undefined,
      c: "",
      d: Number.NaN,
      "Tiêu đề": "x",
      UPPER: 1,
      ok: 1,
      obj: { title: "bí mật" },
    } as unknown as Parameters<typeof cleanProps>[0];
    expect(cleanProps(props)).toEqual({ ok: 1 });
  });

  it("tối đa 8 thuộc tính", () => {
    const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, i]));
    expect(Object.keys(cleanProps(many))).toHaveLength(8);
  });

  it("không có props thì trả object rỗng", () => {
    expect(cleanProps(undefined)).toEqual({});
  });
});

describe("screenOf", () => {
  it("bỏ query và hash", () => {
    expect(screenOf("/lich?task=abc#x")).toBe("/lich");
    expect(screenOf("")).toBe("/");
  });
});
