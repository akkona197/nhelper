import DOMPurify from "dompurify";

/**
 * Làm sạch HTML trước khi đưa vào dangerouslySetInnerHTML.
 * Ghi chú được lưu dưới dạng HTML (Tiptap). Dữ liệu ghi thẳng vào database có thể
 * không đi qua trình soạn thảo, nên mọi chỗ hiển thị HTML phải gọi hàm này.
 */
export function safeHtml(html: string | null | undefined): string {
  if (!html || typeof window === "undefined") return "";
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}
