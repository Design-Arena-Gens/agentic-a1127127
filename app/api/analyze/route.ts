import { NextResponse } from "next/server";
import { load } from "cheerio";

type SummaryResult = {
  prompt: string;
  meta: {
    url: string;
    title: string;
    description: string;
    primaryHeadings: string[];
    buttons: string[];
    navigation: string[];
    listHighlights: string[];
    formCount: number;
    contactPoints: string[];
    media: {
      images: number;
      videos: number;
    };
  };
};

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8"
};

const MAX_HTML_BYTES = 1.6 * 1_000_000; // 1.6 MB cap to avoid runaway downloads.

function sanitizeList(values: string[], minLength = 3) {
  const seen = new Set<string>();
  return values
    .map((value) => value.replace(/\s+/g, " ").trim())
    .filter((value) => value.length >= minLength)
    .filter((value) => {
      const key = value.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function buildPrompt(data: SummaryResult["meta"]) {
  const {
    url,
    title,
    description,
    primaryHeadings,
    buttons,
    navigation,
    listHighlights,
    formCount,
    contactPoints,
    media
  } = data;

  const sections = [
    `You are recreating the full experience of the website currently hosted at ${url}.`,
    `Brand identity: "${title || "Unknown Title"}" with the core positioning "${description ||
      "No meta description available."}".`,
    primaryHeadings.length
      ? `Primary sections to mirror (keep order faithful): ${primaryHeadings
          .map((heading, index) => `${index + 1}. ${heading}`)
          .join("; ")}.`
      : "Primary sections could not be extracted; establish a clear hero, supporting sections, and conversion area.",
    navigation.length
      ? `Top navigation / anchor items: ${navigation.join(" | ")}.`
      : "Nav links not detected; create intuitive navigation that reveals the site's structure.",
    buttons.length
      ? `Key CTAs and interactive controls: ${buttons.join(" • ")}.`
      : "Explicit calls-to-action not detected; craft persuasive CTAs aligned with the offer.",
    listHighlights.length
      ? `Feature & benefit highlights pulled from bullet or card lists: ${listHighlights.join(
          " | "
        )}.`
      : "No explicit feature lists found; synthesize differentiators from context.",
    `Present at least ${Math.max(formCount, 1)} conversion form${
      Math.max(formCount, 1) > 1 ? "s" : ""
    } to capture leads.`,
    contactPoints.length
      ? `Surface these direct contact or social links: ${contactPoints.join(" | ")}.`
      : "No contact links detected; add contact options such as phone, email, and social proof.",
    `Ensure rich media presence with at least ${Math.max(
      media.images,
      6
    )} imagery slots and ${media.videos > 0 ? "embed existing video content." : "optionally add an explainer video."}`,
    "Deliver copy that uses the existing phrasing verbatim where provided, maintaining tone, structure, and storytelling cadence.",
    "After rebuilding every section, end the prompt with a short analytics recap and conversion goal summary."
  ];

  return `PROMPT TO REPLICATE WEBSITE EXPERIENCE:\n${sections
    .map((section) => `- ${section}`)
    .join("\n")}`;
}

export async function POST(req: Request) {
  try {
    const { url } = (await req.json()) as { url?: string };
    if (!url) {
      return NextResponse.json({ error: "Missing URL" }, { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error("Invalid protocol");
      }
    } catch {
      return NextResponse.json({ error: "Invalid URL provided" }, { status: 400 });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);

    const response = await fetch(parsed.toString(), {
      headers: DEFAULT_HEADERS,
      signal: controller.signal
    }).finally(() => clearTimeout(timeout));

    if (!response.ok) {
      return NextResponse.json(
        { error: `Upstream fetch failed with status ${response.status}` },
        { status: 502 }
      );
    }

    const reader = response.body?.getReader();
    if (!reader) {
      return NextResponse.json(
        { error: "Failed to read response stream" },
        { status: 502 }
      );
    }

    let received = 0;
    const chunks: Uint8Array[] = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.length;
        if (received > MAX_HTML_BYTES) {
          return NextResponse.json(
            { error: "HTML download exceeded safe limit" },
            { status: 413 }
          );
        }
      }
    }

    const html = Buffer.concat(chunks).toString("utf8");
    const $ = load(html);

    const title = $("title").first().text().trim() || parsed.host;
    const description =
      $('meta[name="description"]').attr("content")?.trim() ||
      $('meta[property="og:description"]').attr("content")?.trim() ||
      "";

    const headings = sanitizeList(
      $("h1, h2, h3")
        .map((_, element) => $(element).text())
        .get()
    );

    const buttons = sanitizeList(
      $(
        "button, a[role='button'], input[type='submit'], [class*='btn'], [class*='Btn'], [class*='button']"
      )
        .map((_, element) => $(element).text())
        .get()
    );

    const navigation = sanitizeList(
      $("nav a, header a")
        .map((_, element) => $(element).text())
        .get()
    );

    const listHighlights = sanitizeList(
      $("ul li, ol li, .card, .feature")
        .slice(0, 24)
        .map((_, element) => $(element).text())
        .get(),
      12
    ).slice(0, 10);

    const contactPoints = sanitizeList(
      $(
        "a[href^='mailto:'], a[href^='tel:'], a[href*='facebook'], a[href*='linkedin'], a[href*='instagram'], a[href*='twitter'], a[href*='x.com'], a[href*='wa.me'], footer a"
      )
        .map((_, element) => {
          const node = $(element);
          const label = node.text();
          if (label) return label;
          const href = node.attr("href");
          if (!href) return "";
          if (href.startsWith("mailto:")) return `Email: ${href.replace("mailto:", "")}`;
          if (href.startsWith("tel:")) return `Phone: ${href.replace("tel:", "")}`;
          return href;
        })
        .get()
    ).slice(0, 8);

    const formCount = $("form").length;
    const images = $("img").length;
    const videos = $("video, iframe[src*='youtube'], iframe[src*='vimeo']").length;

    const meta: SummaryResult["meta"] = {
      url: parsed.toString(),
      title,
      description,
      primaryHeadings: headings.slice(0, 14),
      buttons: buttons.slice(0, 12),
      navigation: navigation.slice(0, 12),
      listHighlights,
      formCount,
      contactPoints,
      media: {
        images,
        videos
      }
    };

    const prompt = buildPrompt(meta);

    const payload: SummaryResult = {
      prompt,
      meta
    };

    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error && error.name === "AbortError"
        ? "Timed out fetching the target URL"
        : error instanceof Error
        ? error.message
        : "Unknown error";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
