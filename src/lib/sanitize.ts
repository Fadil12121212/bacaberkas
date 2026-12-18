export async function sanitizeHtmlStrict(dirtyHtml: string): Promise<string> {
  if (!dirtyHtml) return "";
  const DOMPurifyModule = await import("dompurify");
  const DOMPurify = DOMPurifyModule.default;
  return DOMPurify.sanitize(dirtyHtml, {
    FORBID_TAGS: [
      "script",
      "style",
      "iframe",
      "object",
      "embed",
      "form",
      "input",
      "button",
      "textarea",
      "select",
    ],
    FORBID_ATTR: [
      "onerror",
      "onload",
      "onclick",
      "onmouseover",
      "onfocus",
      "onblur",
      "onchange",
      "onsubmit",
      "onkeydown",
      "onkeyup",
    ],
  });
}
