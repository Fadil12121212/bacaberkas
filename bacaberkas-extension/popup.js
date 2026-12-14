const statusEl = document.getElementById("status");
const btnSaveMd = document.getElementById("btn-save-md");
const btnPrintPdf = document.getElementById("btn-print-pdf");
const btnOpenApp = document.getElementById("btn-open-app");

function setStatus(message, type = "") {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.className = type ? `status ${type}` : "status";
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || typeof tab.id !== "number") {
    throw new Error("Tab aktif tidak ditemukan.");
  }
  if (
    tab.url &&
    (tab.url.startsWith("chrome://") ||
      tab.url.startsWith("edge://") ||
      tab.url.startsWith("about:"))
  ) {
    throw new Error("Halaman sistem browser tidak dapat diproses.");
  }
  return tab;
}

function extractArticleAsMarkdown() {
  const title = (document.title || "artikel").trim();
  const sourceUrl = window.location.href;

  const candidate =
    document.querySelector("article") ||
    document.querySelector("main") ||
    document.querySelector('[role="main"]') ||
    document.body;

  if (!candidate) {
    return { title, markdown: `# ${title}\n\n> Sumber: ${sourceUrl}\n` };
  }

  const clone = candidate.cloneNode(true);
  const removeSelectors = [
    "nav",
    "footer",
    "aside",
    "header",
    "script",
    "style",
    "noscript",
    "iframe",
    "svg",
    "form",
    '[role="navigation"]',
    '[role="banner"]',
    '[role="complementary"]',
    '[aria-hidden="true"]',
    ".ad",
    ".ads",
    ".advertisement",
    ".promo",
    ".cookie-banner",
  ];
  clone.querySelectorAll(removeSelectors.join(",")).forEach((el) => el.remove());

  function inlineText(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || "").replace(/\s+/g, " ");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = node.tagName.toLowerCase();
    const children = Array.from(node.childNodes).map(inlineText).join("");
    const trimmed = children.trim();
    if (!trimmed && tag !== "br") return "";

    switch (tag) {
      case "strong":
      case "b":
        return `**${trimmed}**`;
      case "em":
      case "i":
        return `*${trimmed}*`;
      case "code":
        return `\`${trimmed}\``;
      case "a": {
        const href = node.getAttribute("href") || "";
        if (!href || href.startsWith("javascript:")) return trimmed;
        return `[${trimmed}](${href})`;
      }
      case "br":
        return "\n";
      default:
        return children;
    }
  }

  function blockToMd(node, depth = 0) {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node.textContent || "").replace(/\s+/g, " ").trim();
      return t ? `${t}\n\n` : "";
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = node.tagName.toLowerCase();

    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const text = inlineText(node).replace(/\s+/g, " ").trim();
      return text ? `${"#".repeat(level)} ${text}\n\n` : "";
    }
    if (tag === "p") {
      const text = inlineText(node).replace(/\s+/g, " ").trim();
      return text ? `${text}\n\n` : "";
    }
    if (tag === "blockquote") {
      const text = inlineText(node).replace(/\s+/g, " ").trim();
      return text ? `> ${text}\n\n` : "";
    }
    if (tag === "pre") {
      const code = (node.textContent || "").trim();
      return code ? `\`\`\`\n${code}\n\`\`\`\n\n` : "";
    }
    if (tag === "hr") {
      return "---\n\n";
    }
    if (tag === "ul" || tag === "ol") {
      const items = Array.from(node.children).filter(
        (c) => c.tagName.toLowerCase() === "li"
      );
      const lines = items
        .map((li, idx) => {
          const prefix = tag === "ol" ? `${idx + 1}. ` : "- ";
          const indent = "  ".repeat(depth);
          const content = inlineText(li).replace(/\s+/g, " ").trim();
          return content ? `${indent}${prefix}${content}` : "";
        })
        .filter(Boolean);
      return lines.length ? `${lines.join("\n")}\n\n` : "";
    }

    return Array.from(node.childNodes)
      .map((child) => blockToMd(child, depth))
      .join("");
  }

  const bodyMd = blockToMd(clone)
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const markdown = `# ${title}\n\n> Sumber: ${sourceUrl}\n\n${bodyMd}\n`;
  return { title, markdown };
}

function injectCleanPrintAndPrint() {
  const styleId = "__bacaberkas_clean_print_style__";
  let styleEl = document.getElementById(styleId);
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = styleId;
    styleEl.textContent = `
      @media print {
        nav, footer, aside, header,
        [role="navigation"], [role="banner"], [role="complementary"],
        .ad, .ads, .advertisement, .cookie-banner {
          display: none !important;
        }
        body {
          background: #ffffff !important;
          color: #111111 !important;
        }
      }
    `;
    document.head.appendChild(styleEl);
  }
  window.print();
}

function sanitizeFilename(name) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9\-_ ]+/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 60) || "artikel-bacaberkas"
  );
}

btnSaveMd?.addEventListener("click", async () => {
  try {
    setStatus("Mengekstrak artikel...");
    const tab = await getActiveTab();
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractArticleAsMarkdown,
    });
    const data = results?.[0]?.result;
    if (!data || !data.markdown) {
      throw new Error("Tidak ada konten artikel yang dapat diekstrak.");
    }

    const bytes = new TextEncoder().encode(data.markdown);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const dataUrl = `data:text/markdown;charset=utf-8;base64,${btoa(binary)}`;
    const filename = `${sanitizeFilename(data.title)}.md`;

    await chrome.downloads.download({
      url: dataUrl,
      filename,
      saveAs: false,
    });
    setStatus(`Tersimpan sebagai ${filename}`, "success");
  } catch (err) {
    setStatus(
      err instanceof Error ? err.message : "Gagal menyimpan Markdown.",
      "error"
    );
  }
});

btnPrintPdf?.addEventListener("click", async () => {
  try {
    setStatus("Menyiapkan halaman cetak bersih...");
    const tab = await getActiveTab();
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: injectCleanPrintAndPrint,
    });
    setStatus("Dialog cetak dibuka.", "success");
  } catch (err) {
    setStatus(
      err instanceof Error ? err.message : "Gagal membuka dialog cetak.",
      "error"
    );
  }
});

btnOpenApp?.addEventListener("click", async () => {
  await chrome.tabs.create({ url: "https://bacaberkas.vercel.app/" });
  window.close();
});
