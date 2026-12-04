export interface ParsedSmartPasteArticle {
  title: string;
  subheadline: string;
  summary: string;
  bodyParagraphs: string[];
  tags: string[];
  location: string;
  seoTitle: string;
  seoDescription: string;
  matchedMode: "labeled" | "positional";
}

type FieldKey =
  | "title"
  | "subheadline"
  | "summary"
  | "body"
  | "tags"
  | "location"
  | "seoTitle"
  | "seoDescription";

const FIELD_LABEL_PATTERNS: Array<{ key: FieldKey; regex: RegExp }> = [
  {
    key: "seoTitle",
    regex: /^(?:\d+[.)]\s*)?(?:seo\s*title|meta\s*title|seo\s*शीर्षक)\s*[:：\-—]\s*(.*)$/i,
  },
  {
    key: "seoDescription",
    regex:
      /^(?:\d+[.)]\s*)?(?:seo\s*description|meta\s*description|seo\s*विवरण|मेटा\s*विवरण)\s*[:：\-—]\s*(.*)$/i,
  },
  {
    key: "subheadline",
    regex:
      /^(?:\d+[.)]\s*)?(?:sub[-\s]*headline|sub[-\s]*title|deck|उप[-\s]*शीर्षक|सब[-\s]*हेडलाइन|सबहेडलाइन)\s*[:：\-—]\s*(.*)$/i,
  },
  {
    key: "title",
    regex:
      /^(?:\d+[.)]\s*)?(?:hindi\s*headline|headline|title|शीर्षक|मुख्य\s*शीर्षक|हेडलाइन|खबर\s*का\s*शीर्षक)\s*[:：\-—]\s*(.*)$/i,
  },
  {
    key: "summary",
    regex:
      /^(?:\d+[.)]\s*)?(?:short\s*summary|summary|excerpt|intro|सारांश|संक्षिप्त\s*सारांश|मुख्य\s*सार|सार)\s*[:：\-—]\s*(.*)$/i,
  },
  {
    key: "body",
    regex:
      /^(?:\d+[.)]\s*)?(?:article\s*body|full\s*article|full\s*news|body|content|story|details|पूर्ण\s*समाचार\s*विवरण|समाचार\s*विवरण|विस्तृत\s*समाचार|मुख्य\s*लेख|लेख|विवरण)\s*[:：\-—]\s*(.*)$/i,
  },
  {
    key: "tags",
    regex:
      /^(?:\d+[.)]\s*)?(?:suggested\s*tags|hash\s*tags|hashtags|tags|keywords|हैशटैग्स|हैशटैग|टैग्स|टैग|कीवर्ड्स)\s*[:：\-—]\s*(.*)$/i,
  },
  {
    key: "location",
    regex: /^(?:\d+[.)]\s*)?(?:location|dateline|स्थान|डेटलाइन)\s*[:：\-—]\s*(.*)$/i,
  },
];

function stripMarkdownWrapper(line: string): string {
  return line
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^\*\*([^*]+)\*\*/, "$1")
    .replace(/^__([^_]+)__/, "$1")
    .replace(/^\*\s+/, "")
    .trim();
}

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function splitTags(raw: string): string[] {
  const cleaned = raw.replace(/^\[|\]$/g, "").trim();
  if (!cleaned) return [];
  const hasSeparator = /[,،|\n]/.test(cleaned);
  const parts = hasSeparator
    ? cleaned.split(/[,،|\n]+/)
    : cleaned.includes("#")
      ? cleaned.split(/\s+/)
      : [cleaned];
  return parts
    .map((t) => cleanInlineMarkdown(t).replace(/^#+/, "").trim())
    .filter((t) => t.length >= 2)
    .slice(0, 20);
}

/**
 * Removes trailing external source URL lines ("Read more: https://...", bare https://...)
 * before parsing tags/body so third-party website links never leak into published copy.
 */
function stripTrailingExternalUrlLines(paragraphs: string[]): string[] {
  const out = [...paragraphs];
  while (out.length > 0) {
    const tail = out[out.length - 1].trim();
    if (/^(?:source|स्रोत|read\s*more|लिंक)\s*[:：]?\s*https?:\/\/\S+$/i.test(tail) || /^https?:\/\/\S+$/i.test(tail)) {
      out.pop();
      continue;
    }
    break;
  }
  return out;
}

/**
 * Detects an unlabeled trailing double-spaced tag or hashtag paragraph
 * (e.g. "मध्य प्रदेश हाई कोर्ट, 7th Pay Scale, ..." OR "#इंदौर #PETC #मध्यप्रदेश").
 */
function extractTrailingTagParagraph(paragraphs: string[]): {
  bodyWithoutTrailingTags: string[];
  extractedTags: string[];
} {
  if (paragraphs.length < 2) {
    return { bodyWithoutTrailingTags: paragraphs, extractedTags: [] };
  }
  const last = paragraphs[paragraphs.length - 1].trim();
  if (!last || /[।?!]$/.test(last)) {
    return { bodyWithoutTrailingTags: paragraphs, extractedTags: [] };
  }
  // Handle space/comma-separated #hashtags block
  const hashtagMatches = last.match(/#[\p{L}\p{M}\p{N}_-]+/gu) ?? [];
  if (hashtagMatches.length >= 2 && last.replace(/#[\p{L}\p{M}\p{N}_-]+/gu, "").replace(/[,،|\s]/g, "").length <= 12) {
    const tags = hashtagMatches.map((h) => h.slice(1).replace(/_/g, " ").trim()).filter(Boolean).slice(0, 20);
    return {
      bodyWithoutTrailingTags: paragraphs.slice(0, -1),
      extractedTags: tags,
    };
  }
  // Ignore multi-sentence prose blocks
  if (last.includes("। ") || /\.\s+[A-Z\u0900-\u097F]/.test(last)) {
    return { bodyWithoutTrailingTags: paragraphs, extractedTags: [] };
  }
  const tokens = splitTags(last);
  const commaCount = (last.match(/[,،|]/g) ?? []).length;
  if (
    commaCount >= 2 &&
    tokens.length >= 3 &&
    tokens.every((t) => t.length <= 60)
  ) {
    return {
      bodyWithoutTrailingTags: paragraphs.slice(0, -1),
      extractedTags: tokens,
    };
  }
  return { bodyWithoutTrailingTags: paragraphs, extractedTags: [] };
}

/**
 * Deterministic parser for ChatGPT / AI-written full article pastes.
 * Supports both labeled sections (Hindi/English) and plain multi-line structured text.
 */
export function parseStructuredArticlePaste(rawText: string): ParsedSmartPasteArticle {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return {
      title: "",
      subheadline: "",
      summary: "",
      bodyParagraphs: [],
      tags: [],
      location: "",
      seoTitle: "",
      seoDescription: "",
      matchedMode: "positional",
    };
  }

  const lines = normalized.split("\n");
  const buckets: Record<FieldKey, string[]> = {
    title: [],
    subheadline: [],
    summary: [],
    body: [],
    tags: [],
    location: [],
    seoTitle: [],
    seoDescription: [],
  };

  let activeField: FieldKey | null = null;
  let labeledSectionCount = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (activeField === "body" || activeField === "summary") {
        buckets[activeField].push("");
      }
      continue;
    }

    const unwrapped = stripMarkdownWrapper(trimmed);
    let matchedLabel = false;

    for (const pat of FIELD_LABEL_PATTERNS) {
      const m = unwrapped.match(pat.regex);
      if (m) {
        activeField = pat.key;
        labeledSectionCount += 1;
        const remainder = cleanInlineMarkdown(m[1] ?? "");
        if (remainder) {
          buckets[pat.key].push(remainder);
        }
        matchedLabel = true;
        break;
      }
    }

    if (matchedLabel) continue;

    if (activeField) {
      buckets[activeField].push(cleanInlineMarkdown(trimmed));
    }
  }

  if (labeledSectionCount >= 2 || (buckets.title.length > 0 && buckets.body.length > 0)) {
    const title = buckets.title.join(" ").trim().slice(0, 255);
    const subheadline = buckets.subheadline.join(" ").trim().slice(0, 400);
    const summaryText = buckets.summary
      .join("\n")
      .replace(/\n{2,}/g, "\n\n")
      .trim();
    const bodyRaw = buckets.body.join("\n");
    const bodyParagraphs = bodyRaw
      .split(/\n{2,}/)
      .flatMap((chunk) =>
        chunk
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
      )
      .filter(Boolean);

    const cleanedBodyInput = stripTrailingExternalUrlLines(
      bodyParagraphs.length > 0
        ? bodyParagraphs
        : summaryText
          ? [summaryText]
          : [],
    );
    const parsedExplicitTags = splitTags(buckets.tags.join(", "));
    const trailingCheck =
      parsedExplicitTags.length === 0
        ? extractTrailingTagParagraph(cleanedBodyInput)
        : { bodyWithoutTrailingTags: cleanedBodyInput, extractedTags: [] };
    const effectiveBody = trailingCheck.bodyWithoutTrailingTags;
    const effectiveSummary =
      summaryText || effectiveBody[0] || title;

    return {
      title,
      subheadline,
      summary: effectiveSummary.slice(0, 1000),
      bodyParagraphs: effectiveBody,
      tags: parsedExplicitTags.length > 0 ? parsedExplicitTags : trailingCheck.extractedTags,
      location: buckets.location.join(" ").trim().slice(0, 120),
      seoTitle: (buckets.seoTitle.join(" ").trim() || title).slice(0, 255),
      seoDescription: (buckets.seoDescription.join(" ").trim() || effectiveSummary).slice(0, 400),
      matchedMode: "labeled",
    };
  }

  // Fallback positional parser for raw unlabeled copy-paste:
  // Block/line 1 -> Title; short Block/line 2 -> Subheadline; next paragraph -> Summary; rest -> Body; trailing comma block -> Tags
  const rawNonEmptyLines = normalized
    .split("\n")
    .map((l) => cleanInlineMarkdown(l.replace(/^#{1,6}\s+/, "")))
    .filter(Boolean);

  if (rawNonEmptyLines.length === 0) {
    return {
      title: "",
      subheadline: "",
      summary: "",
      bodyParagraphs: [],
      tags: [],
      location: "",
      seoTitle: "",
      seoDescription: "",
      matchedMode: "positional",
    };
  }

  const trailingPositional = extractTrailingTagParagraph(
    stripTrailingExternalUrlLines(rawNonEmptyLines),
  );
  const nonEmptyLines = trailingPositional.bodyWithoutTrailingTags;
  const title = nonEmptyLines[0].slice(0, 255);
  let cursor = 1;
  let subheadline = "";
  if (nonEmptyLines[cursor] && nonEmptyLines[cursor].length <= 220 && nonEmptyLines.length >= 3) {
    subheadline = nonEmptyLines[cursor].slice(0, 400);
    cursor += 1;
  }

  const remainingBlocks = nonEmptyLines.slice(cursor);
  const summary = (remainingBlocks[0] ?? subheadline ?? title).slice(0, 1000);
  const bodyParagraphs =
    remainingBlocks.length > 1
      ? remainingBlocks.slice(1)
      : remainingBlocks.length === 1
        ? remainingBlocks
        : subheadline
          ? [subheadline]
          : [title];

  return {
    title,
    subheadline,
    summary,
    bodyParagraphs,
    tags: trailingPositional.extractedTags,
    location: "",
    seoTitle: title,
    seoDescription: summary.slice(0, 400),
    matchedMode: "positional",
  };
}

export function buildChatGptCopyPrompt(params: {
  title: string;
  summary: string;
  bodyText: string;
  supportingNotes: string;
  categoryName: string;
}): string {
  const rawScript = [
    params.title ? `मूल शीर्षक: ${params.title}` : "",
    params.summary ? `सारांश: ${params.summary}` : "",
    params.bodyText ? `मूल विवरण:\n${params.bodyText}` : "",
    params.supportingNotes ? `संदर्भ नोट्स:\n${params.supportingNotes}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return [
    `आप 'अनमोल संदेश' (${params.categoryName} डेस्क) के वरिष्ठ हिंदी संपादक हैं।`,
    "नीचे दी गई कच्ची समाचार स्क्रिप्ट को अनमोल संदेश के पाठकों के लिए मौलिक, तथ्यात्मक और सहज हिंदी में पुनः लिखें। किसी भी बाहरी चैनल या अन्य वेबसाइट का नाम न लिखें।",
    "कृपया उत्तर ठीक इसी प्रारूप में दें ताकि एक क्लिक में CMS में पेस्ट हो सके:",
    "",
    "शीर्षक: <नया आकर्षक हिंदी शीर्षक>",
    "उपशीर्षक: <संक्षिप्त 1-पंक्ति उपशीर्षक>",
    "सारांश: <2-3 पंक्तियों का सटीक सार>",
    "लेख:",
    "<पहला अनुच्छेद>",
    "",
    "<दूसरा अनुच्छेद>",
    "",
    "<तीसरा/अंतिम अनुच्छेद>",
    "",
    "टैग्स: <कौमा से अलग 4-5 हिंदी टैग्स>",
    "",
    "--- कच्ची स्क्रिप्ट ---",
    rawScript.replace(/https?:\/\/\S+/gi, "").trim(),
  ].join("\n");
}
