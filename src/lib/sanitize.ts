export async function sanitizeHtmlStrict(dirtyHtml: string): Promise<string> {
  if (!dirtyHtml) return "";
  const DOMPurifyModule = await import("dompurify");
  const DOMPurify = DOMPurifyModule.default;
  return DOMPurify.sanitize(dirtyHtml, {
    USE_PROFILES: { html: true },
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP:
      /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$)|data:image\/(?:png|jpeg|jpg|gif|webp);base64,)/i,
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
      "link",
      "meta",
      "base",
      "noscript",
      "template",
      "svg",
      "math",
    ],
    FORBID_ATTR: [
      "style",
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
