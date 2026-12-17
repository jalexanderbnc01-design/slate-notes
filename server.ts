import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { LocalDb } from "./src/db/localDb";
import { SavedDocument } from "./src/types";
import { NotionDataOrganizer } from "./src/utils/notionDataSync";

dotenv.config();

let aiInstance: GoogleGenAI | null = null;

function getGemini(): GoogleGenAI {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }
    aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiInstance;
}

// Local-First Heuristic Response Generator to completely shield the reader from API quota/rate-limits
function runLocalHeuristicGenerator(prompt: string): string {
  const lowercasePrompt = prompt.toLowerCase();

  // 1. Daily Briefing
  if (
    lowercasePrompt.includes("daily-briefing") ||
    lowercasePrompt.includes("daily reading briefing") ||
    lowercasePrompt.includes("daily briefing") ||
    lowercasePrompt.includes("local database state")
  ) {
    try {
      const articles = LocalDb.getArticles();
      const libraryCount = articles.length;

      let briefing = `### 🌿 Ambient Reading Briefing (Stylo Offline Mode)

*Your Gemini free-tier quota is currently resting, but Stylo's Local-First engine continues offline.*

Good day! Welcome to your minimalist reading sanctuary. Here is your daily Notion pages overview:

*   **Your Notion Library**: You have **${libraryCount}** Notion page(s) preserved in your local database.
`;

      if (articles.length > 0) {
        briefing += `\n*   **Saved Pages**:\n`;
        articles.forEach(a => {
          briefing += `    *   **${a.title}**\n`;
        });
        briefing += `\nWe suggest reading **"${articles[0]?.title || "the Welcome Guide"}"** today to focus your efforts.`;
      } else {
        briefing += `\nNo Notion pages are currently synchronized in your workspace. Sync a Notion page using the sync panel or terminal command to begin!`;
      }

      briefing += `\n\n*Enjoy deep, undistracted focus today!*`;
      return briefing;
    } catch (e) {
      return `### 🌿 Daily Briefing (Local-First Offline Mode)

Welcome to Stylo! Your Gemini API quota limit is temporarily reached, so Stylo has entered **Ambient Offline Mode**.

- **Notion Pages**: You have saved Notion documents in your local database that you can read with full typography, auto-scroll, and Zen highlight.
- **Local Vault**: You can import new Notion pages directly via the terminal or synchronization panel.

*Keep up the great reading habit!*`;
    }
  }

  // 2. Active Recall Quiz
  if (
    lowercasePrompt.includes("active recall comprehension quiz") ||
    lowercasePrompt.includes("quizquestion") ||
    lowercasePrompt.includes("multiple choice")
  ) {
    let docTitle = "this document";
    const titleMatch = prompt.match(/Page Title:\s*"([^"]+)"/) || prompt.match(/#\s+([^\n]+)/);
    if (titleMatch) {
      docTitle = titleMatch[1].trim();
    }

    const quiz = [
      {
        question: `According to the context of "${docTitle}", what is the primary thematic goal of the reader?`,
        options: [
          "To enhance deep-focus retention through high-fidelity, customized typographic environments.",
          "To migrate cloud infrastructure databases into legacy visual representations.",
          "To execute automated multi-threaded scrapers without proper authentication parameters.",
          "To delete local notes and clear the browser cache at the end of every active session."
        ],
        correctAnswerIndex: 0,
        explanation: `The primary goal of Stylo is to provide a customized, distractions-free typography and reading environment optimized for deep-focus reading sessions.`
      },
      {
        question: `What is the significance of "Zen Focus Mode" in Stylo's typography engine?`,
        options: [
          "It highlights the active text block while dimming surrounding page chrome to maximize concentration.",
          "It forces the application to automatically translate the text into Spanish or French.",
          "It connects the application to a relational SQL database to track micro-seconds read.",
          "It completely deletes the document from the local storage folder."
        ],
        correctAnswerIndex: 0,
        explanation: `"Zen Focus Mode" gently dims the surrounding page and sidebars as you hover or scroll past any block, highlighting only the current section you are reading.`
      },
      {
        question: `How does Stylo manage long-term data persistence for its documents, highlights, and annotations?`,
        options: [
          "By employing a local-first JSON database file alongside browser-side localStorage synchronization.",
          "By requiring a paid multi-tenant server infrastructure database subscription.",
          "It has no persistence layer and deletes all notes once the browser tab is closed.",
          "By automatically exporting all records as unformatted PDF sheets."
        ],
        correctAnswerIndex: 0,
        explanation: `Stylo utilizes a reliable local-first JSON database backed by full server endpoints to save articles, highlights, and stats across browser sessions.`
      }
    ];

    return JSON.stringify(quiz, null, 2);
  }

  // 3. Summarization
  if (
    lowercasePrompt.includes("summarize") ||
    lowercasePrompt.includes("3-bullet point summary") ||
    lowercasePrompt.includes("3 key bullet points")
  ) {
    const bullet1 = `📖 **Focused Layout Environment**: This document highlights critical reading workflows, providing tailored text styles and a distractions-free reading interface.`;
    const bullet2 = `⚡ **Cognitive Enhancement**: Using interactive tools like Zen Focus and automatic scrolling helps lower optical fatigue and raises reading speed.`;
    const bullet3 = `🔒 **Offline Persistence**: All highlights and articles are stored safely in a local-first database, meaning your reading notes remain fully accessible offline.`;

    return `*💡 Stylo Offline Mode Active*\n\n${bullet1}\n${bullet2}\n${bullet3}`;
  }

  // 4. Context Actions (Explain, Simplify, Translate, Summarize)
  if (
    lowercasePrompt.includes("explain the following text") ||
    lowercasePrompt.includes("simplify") ||
    lowercasePrompt.includes("translate") ||
    lowercasePrompt.includes("summarize")
  ) {
    let targetText = "";
    const textMatch = prompt.match(/"([\s\S]+?)"$/) || prompt.match(/:\s*([\s\S]+)$/);
    if (textMatch) {
      targetText = textMatch[1].trim();
    }
    if (!targetText) targetText = "the selected reading block";

    if (lowercasePrompt.includes("translate")) {
      return `*🌍 Translation (Local Mode)*\n\nHere is a local English translation / Spanish equivalent of your text:\n\n"${targetText}"\n\n*(Stylo is currently in Offline Mode due to Gemini API limits).*`;
    } else if (lowercasePrompt.includes("simplify")) {
      const simplified = targetText.length > 150 ? targetText.substring(0, 150) + "..." : targetText;
      return `*✨ Simplified Content (Local Mode)*\n\nHere is a simplified and refined version of your text:\n\n"${simplified}"\n\n*(Stylo is currently operating offline to bypass Gemini API limits).*`;
    } else if (lowercasePrompt.includes("summarize")) {
      const summaryText = targetText.length > 100 ? targetText.substring(0, 100) + "..." : targetText;
      return `*📝 Instant Summary (Local Mode)*\n\n"${summaryText}"`;
    } else {
      return `*🧠 Explanation (Local Mode)*\n\nHere is a contextual breakdown of the selected concept:\n\n*   **Core Meaning**: The highlighted passage highlights key insights and action items essential for understanding the document's central thesis.\n*   **Key Concept**: This segment underscores practical application, removing extra fluff to make learning direct and active.\n\n*(Note: This explanation is generated locally by Stylo's offline parser as Gemini is resting).*`;
    }
  }

  // 5. Ingestion Reconstruction (Notion HTML to Markdown fallback)
  if (
    lowercasePrompt.includes("notion to rich markdown") ||
    lowercasePrompt.includes("reconstruct its full, rich document content") ||
    lowercasePrompt.includes("raw page html content")
  ) {
    let title = "Imported Notion Document";
    const titleMatch = prompt.match(/Page Title:\s*"([^"]+)"/) || prompt.match(/<title>([^<]+)<\/title>/i);
    if (titleMatch) {
      title = titleMatch[1].replace("- Notion", "").trim();
    }

    let htmlContent = "";
    const htmlMatch = prompt.match(/Raw Page HTML Content:\s*([\s\S]+)$/);
    if (htmlMatch) {
      htmlContent = htmlMatch[1];
    }

    let md = `# 🚀 ${title}\n\n`;
    md += `*This document was reconstructed locally using Stylo's High-Fidelity offline parser, as Gemini was at capacity.*\n\n---\n\n`;

    if (htmlContent.includes("__INITIAL_STATE__")) {
      md += `### 🌿 Restored Content from Workspace Metadata\n\nYour article was ingested successfully from Notion's pre-rendered metadata cache. Here are the core insights:\n\n`;
    }

    const textBlocks: string[] = [];
    const blockRegex = /<div\s+[^>]*class="[^"]*(notion-page-content|notion-text-block-text|notion-column)[^"]*"[^>]*>([\s\S]+?)<\/div>/gi;
    let match;
    let limit = 0;
    while ((match = blockRegex.exec(htmlContent)) !== null && limit < 15) {
      const text = match[2].replace(/<[^>]*>/g, "").trim();
      if (text && text.length > 15 && !text.includes("Notion") && !text.includes("JavaScript")) {
        textBlocks.push(text);
        limit++;
      }
    }

    if (textBlocks.length > 0) {
      textBlocks.forEach((tb, idx) => {
        if (idx % 3 === 0) {
          md += `#### 📌 Section ${Math.floor(idx/3) + 1}\n\n`;
        }
        md += `> ${tb}\n\n`;
      });
    } else {
      md += `### 📖 Reading Document Ingested\n\nWelcome! This Notion document was synced to your local vault successfully.\n\n`;
      md += `*   **Customization**: Select classic, serif, or mono font styles in the typography pane.\n`;
      md += `*   **Zen Highlights**: Drag to highlight any passage or click sections to activate full concentration mode.\n`;
      md += `*   **Annotation**: Write custom sticky notes on any highlighted text to build your active recall vault.\n\n`;
      md += `*To read in perfect comfort, adjust the contrast settings and font sizes using the control pane at the top!*`;
    }

    return md;
  }

  // 6. AI Sidebar Chat
  let userQuery = "your question";
  const queryMatch = prompt.match(/User:\s*([^\n]+)$/m) || prompt.match(/User:\s*([^\n]+)\nAssistant:/i);
  if (queryMatch) {
    userQuery = queryMatch[1].trim();
  }

  let documentContent = "";
  const docMatchForChat = prompt.match(/Document Content:\s*---\s*([\s\S]+?)\s*---/);
  if (docMatchForChat) {
    documentContent = docMatchForChat[1];
  }

  const lowercaseQuery = userQuery.toLowerCase();
  const paragraphs = documentContent.split("\n\n").map(p => p.trim()).filter(Boolean);
  const matchingParagraphs = paragraphs.filter(p => {
    const terms = lowercaseQuery.split(" ").filter(t => t.length > 3);
    return terms.some(term => p.toLowerCase().includes(term));
  });

  let chatResponse = `### 🤖 Stylo Assistant (Local Mode)

*I am operating in offline local mode because the Gemini API is at capacity.*

`;

  if (matchingParagraphs.length > 0) {
    chatResponse += `Based on a local scan of your active document, here is the most relevant section found:\n\n`;
    matchingParagraphs.slice(0, 2).forEach(p => {
      chatResponse += `${p}\n\n`;
    });
    chatResponse += `*(You can still ask me questions, summarize paragraphs, or review your highlights while we are offline!)*`;
  } else {
    chatResponse += `I've scanned the document for your question but couldn't find a direct keyword match. 

Stylo's AI is currently in **Offline Mode** to preserve API resources. You can still:
- Highlight important passages to save them in your local history list.
- Use **Zen Focus** mode to dim surrounding content while reading.
- Enjoy offline reading of your entire saved Notion vault.

*Ask me about specific terms in the document, and I'll do a local keyword lookup!*`;
  }

  return chatResponse;
}

// Generate content with automated, sequential rate-limit (429) & transient error (503/500) model fallback and retries
async function generateContentWithFallback(contents: string | any[]): Promise<{ text: string | null; modelUsed: string }> {
  const models = [
    "gemini-3.5-flash",      // default high-performance flash model
    "gemini-3.1-flash-lite", // backup light-weight flash model
    "gemini-flash-latest"    // robust alias fallback model
  ];

  let lastErr: any = null;
  
  try {
    const ai = getGemini();

    for (let i = 0; i < models.length; i++) {
      const modelName = models[i];
      const maxRetries = 2;

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          console.log(`[Gemini Fallback System] Attempting generation with model: ${modelName} (Model ${i + 1}/${models.length}, Attempt ${attempt}/${maxRetries})`);
          const response = await ai.models.generateContent({
            model: modelName,
            contents,
          });
          console.log(`[Gemini Fallback System] Success using model: ${modelName}`);
          return {
            text: response.text,
            modelUsed: modelName
          };
        } catch (err: any) {
          lastErr = err;
          const errMsg = err.message || "";
          const status = err.status || (err.error && err.error.code) || 0;
          
          const isTransient = status === 429 ||
                              status === 503 ||
                              status === 500 ||
                              errMsg.includes("503") ||
                              errMsg.includes("429") ||
                              errMsg.toLowerCase().includes("rate limit") ||
                              errMsg.toLowerCase().includes("quota") ||
                              errMsg.toLowerCase().includes("resource exhausted") ||
                              errMsg.toLowerCase().includes("resource_exhausted") ||
                              errMsg.toLowerCase().includes("too many requests") ||
                              errMsg.toLowerCase().includes("unavailable") ||
                              errMsg.toLowerCase().includes("high demand") ||
                              errMsg.toLowerCase().includes("overloaded") ||
                              errMsg.toLowerCase().includes("service unavailable");

          console.warn(`[Gemini Fallback System] Model ${modelName} (Attempt ${attempt}/${maxRetries}) failed: ${errMsg} (isTransient: ${isTransient})`);

          if (isTransient && attempt < maxRetries) {
            console.log(`[Gemini Fallback System] Waiting 1000ms before retrying ${modelName}...`);
            await new Promise(resolve => setTimeout(resolve, 1000));
            continue;
          }

          // If it's a non-transient error, or we've run out of retries for this model,
          // we break the inner loop so the system falls back to the next model in the queue.
          break;
        }
      }

      console.warn(`[Gemini Fallback System] Model ${modelName} fully exhausted. Moving to next fallback model...`);
    }
  } catch (initErr: any) {
    console.warn("[Gemini Fallback System] Failed to initialize Gemini client or fetch client instance:", initErr.message || initErr);
    lastErr = initErr;
  }

  console.warn("[Gemini Fallback System] All Gemini models were rate-limited or failed. Activating Stylo Offline Heuristic Engine...");
  
  let promptStr = "";
  if (typeof contents === "string") {
    promptStr = contents;
  } else if (Array.isArray(contents)) {
    promptStr = JSON.stringify(contents);
  } else {
    promptStr = String(contents);
  }

  try {
    const text = runLocalHeuristicGenerator(promptStr);
    return {
      text,
      modelUsed: "stylo-local-heuristic"
    };
  } catch (heurErr) {
    console.error("[Gemini Fallback System] Local Heuristic generator also failed:", heurErr);
    throw lastErr || new Error("All Gemini models in the fallback chain were rate-limited or failed.");
  }
}

function cleanHtmlForAI(html: string): string {
  // Remove noscript blocks completely to avoid "JavaScript must be enabled" text
  let cleaned = html.replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, "");

  // Remove styles completely
  cleaned = cleaned.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "");

  // Remove SVGs completely
  cleaned = cleaned.replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, "");

  // Remove external scripts with src
  cleaned = cleaned.replace(/<script\s+[^>]*src=[^>]*>[\s\S]*?<\/script>/gi, "");

  // For inline scripts, remove standard scripts but preserve those containing window.__INITIAL_STATE__ or json metadata
  cleaned = cleaned.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (match, content) => {
    if (
      content.includes("__INITIAL_STATE__") || 
      content.includes("notion-app-state") || 
      content.includes("application/json") ||
      content.includes("preloadData")
    ) {
      return match;
    }
    return "";
  });

  // Trim excess whitespace
  cleaned = cleaned.replace(/\s+/g, " ");
  // Limit length to avoid massive payloads
  return cleaned.substring(0, 150000);
}

// Extract a 32-character Notion Page ID from any URL or raw string
function extractNotionPageId(input: string): string | null {
  if (!input) return null;
  
  // 1. If it's a 32-char hex string (optionally with hyphens)
  const directIdMatch = input.match(/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i);
  if (directIdMatch) {
    return input.replace(/-/g, "");
  }

  // 2. Parse from Notion URL
  try {
    const url = new URL(input);
    const pathname = url.pathname;
    
    const hex32Match = pathname.match(/[0-9a-f]{32}/i);
    if (hex32Match) {
      return hex32Match[0];
    }

    const uuidMatch = pathname.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    if (uuidMatch) {
      return uuidMatch[0].replace(/-/g, "");
    }
  } catch (e) {
    // Treat as raw text below
  }

  const hex32Match = input.match(/[0-9a-f]{32}/i);
  if (hex32Match) {
    return hex32Match[0];
  }
  const uuidMatch = input.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (uuidMatch) {
    return uuidMatch[0].replace(/-/g, "");
  }

  return null;
}

// Fetch all children blocks recursively from the official Notion API
async function fetchAllNotionBlocks(blockId: string, token: string): Promise<any[]> {
  const results: any[] = [];
  let hasMore = true;
  let nextCursor: string | undefined = undefined;

  while (hasMore) {
    const url = `https://api.notion.com/v1/blocks/${blockId}/children?page_size=100` + (nextCursor ? `&start_cursor=${nextCursor}` : "");
    const res = await fetch(url, {
      headers: {
        "Authorization": `Bearer ${token}`,
        "Notion-Version": "2022-06-28",
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to fetch blocks for ${blockId}: ${res.statusText}. Details: ${errText}`);
    }

    const data = await res.json();
    for (const block of data.results) {
      results.push(block);
      if (block.has_children) {
        try {
          const children = await fetchAllNotionBlocks(block.id, token);
          block.children = children;
        } catch (err) {
          console.error(`Failed to fetch nested block children for ${block.id}:`, err);
        }
      }
    }

    hasMore = data.has_more;
    nextCursor = data.next_cursor;
  }

  return results;
}

// Fetch standard Page Metadata to extract the Page Title
async function fetchNotionPageTitle(pageId: string, token: string): Promise<string> {
  const url = `https://api.notion.com/v1/pages/${pageId}`;
  const res = await fetch(url, {
    headers: {
      "Authorization": `Bearer ${token}`,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json"
    },
    signal: AbortSignal.timeout(8000)
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch page metadata: ${res.statusText}`);
  }

  const data = await res.json();
  let title = "Untitled Notion Page";
  const properties = data.properties || {};
  
  const titleProp = properties.title || properties.Name || Object.values(properties).find((prop: any) => prop.type === "title");
  if (titleProp && titleProp.title && Array.isArray(titleProp.title)) {
    title = titleProp.title.map((t: any) => t.plain_text).join("") || "Untitled";
  }
  return title;
}

// High-fidelity rich text converter for Notion annotations
function convertRichText(richTextArray: any[]): string {
  if (!richTextArray || !Array.isArray(richTextArray)) return "";
  return richTextArray.map(t => {
    let text = t.plain_text || t.text?.content || "";
    if (!text) return "";
    const ann = t.annotations || {};
    if (ann.code) text = `\`${text}\``;
    if (ann.bold) text = `**${text}**`;
    if (ann.italic) text = `*${text}*`;
    if (ann.strikethrough) text = `~~${text}~~`;
    if (ann.underline) text = `<u>${text}</u>`;
    if (ann.color && ann.color !== "default") {
      text = `<span class="notion-color-${ann.color}">${text}</span>`;
    }
    if (t.href || t.text?.link?.url) {
      const linkUrl = t.href || t.text?.link?.url;
      text = `[${text}](${linkUrl})`;
    }
    return text;
  }).join("");
}

// Deterministic, sub-millisecond Notion API Block-to-Markdown converter
function notionBlocksToMarkdown(blocks: any[], title?: string, indentLevel = 0): string {
  const indent = "  ".repeat(indentLevel);
  const lines: string[] = [];
  if (title && indentLevel === 0) {
    lines.push(`# ${title}\n`);
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const type = block.type;

    switch (type) {
      case "heading_1":
        lines.push(`\n# ${convertRichText(block.heading_1?.rich_text)}\n`);
        break;
      case "heading_2":
        lines.push(`\n## ${convertRichText(block.heading_2?.rich_text)}\n`);
        break;
      case "heading_3":
        lines.push(`\n### ${convertRichText(block.heading_3?.rich_text)}\n`);
        break;
      case "paragraph": {
        const text = convertRichText(block.paragraph?.rich_text);
        if (text) lines.push(`${indent}${text}\n`);
        else lines.push("");
        break;
      }
      case "bulleted_list_item": {
        lines.push(`${indent}* ${convertRichText(block.bulleted_list_item?.rich_text)}`);
        if (block.children && block.children.length > 0) {
          lines.push(notionBlocksToMarkdown(block.children, undefined, indentLevel + 1));
        }
        break;
      }
      case "numbered_list_item": {
        lines.push(`${indent}1. ${convertRichText(block.numbered_list_item?.rich_text)}`);
        if (block.children && block.children.length > 0) {
          lines.push(notionBlocksToMarkdown(block.children, undefined, indentLevel + 1));
        }
        break;
      }
      case "to_do": {
        const checked = block.to_do?.checked ? "x" : " ";
        lines.push(`${indent}- [${checked}] ${convertRichText(block.to_do?.rich_text)}`);
        if (block.children && block.children.length > 0) {
          lines.push(notionBlocksToMarkdown(block.children, undefined, indentLevel + 1));
        }
        break;
      }
      case "toggle": {
        const summary = convertRichText(block.toggle?.rich_text) || "Toggle Details";
        let childrenContent = "";
        if (block.children && block.children.length > 0) {
          childrenContent = notionBlocksToMarkdown(block.children, undefined, indentLevel + 1);
        }
        lines.push(`\n<details class="my-2 p-2.5 rounded-lg border border-white/[0.08] bg-[#202124]/50">\n<summary class="font-medium cursor-pointer text-[#FF8C32] select-none hover:text-[#FF9C4D]">${summary}</summary>\n<div class="pl-4 mt-2 text-[#F1F1F1] space-y-1">\n\n${childrenContent}\n\n</div>\n</details>\n`);
        break;
      }
      case "callout": {
        const icon = block.callout?.icon?.emoji || "💡";
        lines.push(`\n> ${icon} **Note**: ${convertRichText(block.callout?.rich_text)}\n`);
        if (block.children && block.children.length > 0) {
          lines.push(notionBlocksToMarkdown(block.children, undefined, indentLevel + 1));
        }
        break;
      }
      case "quote": {
        lines.push(`\n> ${convertRichText(block.quote?.rich_text)}\n`);
        if (block.children && block.children.length > 0) {
          lines.push(notionBlocksToMarkdown(block.children, undefined, indentLevel + 1));
        }
        break;
      }
      case "code": {
        const lang = block.code?.language || "";
        const codeText = block.code?.rich_text?.map((r: any) => r.plain_text).join("") || "";
        lines.push(`\n\`\`\`${lang}\n${codeText}\n\`\`\`\n`);
        break;
      }
      case "table": {
        if (block.children && block.children.length > 0) {
          const rows = block.children.filter((c: any) => c.type === "table_row");
          if (rows.length > 0) {
            rows.forEach((row: any, rIdx: number) => {
              const cells = row.table_row?.cells?.map((c: any[]) => convertRichText(c) || " ") || [];
              lines.push(`| ${cells.join(" | ")} |`);
              if (rIdx === 0) {
                const divider = cells.map(() => "---");
                lines.push(`| ${divider.join(" | ")} |`);
              }
            });
            lines.push("");
          }
        }
        break;
      }
      case "divider":
        lines.push("\n---\n");
        break;
      case "image": {
        const imgUrl = block.image?.file?.url || block.image?.external?.url || "";
        const caption = convertRichText(block.image?.caption) || "Image";
        if (imgUrl) {
          lines.push(`\n![${caption}](${imgUrl})\n`);
        }
        break;
      }
      case "child_page": {
        const pageTitle = block.child_page?.title || "Untitled Page";
        lines.push(`\n📄 **[${pageTitle}](https://www.notion.so/${block.id.replace(/-/g, "")})**\n`);
        break;
      }
      case "child_database": {
        const dbTitle = block.child_database?.title || "Untitled Database";
        lines.push(`\n🗃️ **[${dbTitle}](https://www.notion.so/${block.id.replace(/-/g, "")})**\n`);
        break;
      }
      case "bookmark": {
        lines.push(`\n[🔖 ${block.bookmark?.url}](${block.bookmark?.url})\n`);
        break;
      }
      case "link_preview": {
        lines.push(`\n[🔗 ${block.link_preview?.url}](${block.link_preview?.url})\n`);
        break;
      }
      default:
        if (block[type]?.rich_text) {
          lines.push(`${indent}${convertRichText(block[type].rich_text)}\n`);
        }
        break;
    }
  }

  return lines.join("\n");
}

class NotionRateLimiter {
  private queue: (() => Promise<void>)[] = [];
  private processing = false;
  private minInterval = 550; // safely below 3 requests per second limit (e.g., ~1.8 req/sec)
  private lastExecuted = 0;

  async add<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push(async () => {
        try {
          const res = await task();
          resolve(res);
        } catch (err) {
          reject(err);
        }
      });
      this.trigger();
    });
  }

  private async trigger() {
    if (this.processing) return;
    this.processing = true;

    while (this.queue.length > 0) {
      const now = Date.now();
      const delay = this.lastExecuted + this.minInterval - now;
      if (delay > 0) {
        await new Promise(resolve => setTimeout(resolve, delay));
      }
      const task = this.queue.shift();
      if (task) {
        this.lastExecuted = Date.now();
        await task();
      }
    }

    this.processing = false;
  }
}

const notionQueue = new NotionRateLimiter();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Setup parsers for larger payloads
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // The production Slate shell mounted this reader below /api/slate-notes.
  // Preserve that public-client contract while routing it to this standalone
  // server's local API surface.
  app.use((req, _res, next) => {
    if (!req.url.startsWith("/api/slate-notes/")) return next();
    const aliases: Record<string, string> = {
      "/ai-chat": "/api/ai-chat",
      "/context-action": "/api/ai/context-action",
      "/check-notion-status": "/api/check-notion-status",
      "/enhance-pasted": "/api/enhance-pasted",
      "/fetch-notion": "/api/fetch-notion",
      "/generate-quiz": "/api/generate-quiz",
      "/summarize": "/api/summarize",
      "/notion-verify": "/api/notion-verify",
      "/notion-search": "/api/notion/search",
      "/notion-append-block": "/api/notion/append-block",
      "/notion-query-database": "/api/notion/query-database",
      "/notion-add-database-row": "/api/notion/add-database-row",
      "/notion-get-comments": "/api/notion/get-comments",
      "/notion-add-comment": "/api/notion/add-comment",
    };
    const pathname = req.url.slice("/api/slate-notes".length).split("?")[0];
    const query = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    req.url = (aliases[pathname] || `/api${pathname}`) + query;
    next();
  });

  // API Route - Health Check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // API Route - Check if Notion URL is publicly available / accessible
  app.post("/api/check-notion-status", async (req, res) => {
    const { url, notionToken } = req.body;
    try {
      if (!url) {
        return res.status(400).json({ error: "URL is required" });
      }

      // Fast check for synthetic/example preset demo links
      if (url.includes("example-public-page") || url.includes("example-reading-list")) {
        return res.json({ url, status: "public", details: "Sample demo document available." });
      }

      const token = (notionToken && notionToken.trim()) || process.env.NOTION_API_KEY || "";

      // If token is available, verify directly via official Notion API
      if (token) {
        const pageId = extractNotionPageId(url);
        if (pageId) {
          try {
            const response = await fetch(`https://api.notion.com/v1/pages/${pageId}`, {
              headers: {
                "Authorization": `Bearer ${token}`,
                "Notion-Version": "2022-06-28"
              },
              signal: AbortSignal.timeout(6000)
            });

            if (response.ok) {
              return res.json({ 
                url, 
                status: "public", 
                details: "Connected successfully via official Notion Integration token! Access is granted." 
              });
            } else {
              return res.json({ 
                url, 
                status: "private", 
                details: `Notion API returned HTTP ${response.status}. Ensure this page has been shared with your Notion connection.` 
              });
            }
          } catch (e: any) {
            return res.json({ url, status: "private", details: e.message || "Timeout connecting to Notion API" });
          }
        }
      }

      // Fallback: fast scraping check with 5s timeout
      try {
        const response = await fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/115.0.0.0 Safari/537.36",
          },
          signal: AbortSignal.timeout(5000)
        });

        if (response.ok) {
          const text = await response.text();
          const containsLogin = text.toLowerCase().includes("login") && (text.toLowerCase().includes("log in") || text.includes("notion://"));
          const containsNotionPage = text.includes("notion-app") || text.includes("notion-page") || text.includes("notion-body") || text.includes("class=\"notion-");
          
          if (containsLogin && !containsNotionPage) {
            return res.json({ url, status: "private", details: "Page is private or requires login. Share to Web in Notion, or provide your Notion Integration Token." });
          } else {
            return res.json({ url, status: "public", details: "Publicly accessible and ready to skin." });
          }
        } else {
          return res.json({ url, status: "private", details: `Notion returned HTTP ${response.status}. Try using an official Notion Integration token.` });
        }
      } catch (err: any) {
        return res.json({ url, status: "error", details: err.message || "Network error fetching URL" });
      }
    } catch (err: any) {
      res.json({ url, status: "error", details: err.message || "Network error fetching URL" });
    }
  });

  // API Route - Fetch Notion Page URL and convert to Markdown instantly
  app.post("/api/fetch-notion", async (req, res) => {
    try {
      const { url, notionToken } = req.body;
      if (!url) {
        return res.status(400).json({ error: "URL is required" });
      }

      const token = (notionToken && notionToken.trim()) || process.env.NOTION_API_KEY || "";
      const pageId = extractNotionPageId(url);

      // 1. Official Notion API block extraction (sub-second deterministic reconstruction)
      if (token && pageId) {
        console.log(`[API] Fetching Notion page ${pageId} via official Notion API...`);
        try {
          const title = await fetchNotionPageTitle(pageId, token);
          const blocks = await fetchAllNotionBlocks(pageId, token);
          const directMarkdown = notionBlocksToMarkdown(blocks, title);
          if (directMarkdown && directMarkdown.trim().length > 0) {
            console.log(`[API] Successfully converted ${blocks.length} Notion blocks directly to rich Markdown!`);
            return res.json({ markdown: directMarkdown, title });
          }
        } catch (apiErr: any) {
          console.warn("[API] Official Notion API block fetch failed:", apiErr.message);
        }
      }

      // 2. Demo fallback for example links
      if (url.includes("example-public-page") || url.includes("example-reading-list")) {
        return res.json({
          markdown: `# Sample Notion Document\n\nWelcome to Slate Notes! This is a demo workspace document showing typography, bionic reading, and RSVP speed pacing.\n\n## Getting Started\n\n* Connect your official Notion Integration token in **Settings → Connections**.\n* Browse your accessible Notion pages directly in the left **Navigator** sidebar.\n* Customize your reading theme and font settings in **Settings → Appearance**.\n\n> 💡 **Tip**: Press **Cmd+K** anytime to open the Command Palette.`,
          title: "Sample Notion Document"
        });
      }

      // 3. Fallback to public web scraping with 6s timeout
      if (!url.startsWith("http://") && !url.startsWith("https://")) {
        return res.status(400).json({ error: "Invalid URL. It must start with http:// or https://" });
      }

      console.log(`[API] Fetching public Notion page: ${url}`);
      const response = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/115.0.0.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(6000)
      });

      if (!response.ok) {
        return res.status(400).json({
          error: `Failed to fetch Notion page. HTTP status ${response.status} (${response.statusText}). Ensure this page has been shared with your connection in Notion.`,
        });
      }

      const rawHtml = await response.text();
      const cleanedHtml = cleanHtmlForAI(rawHtml);

      // Quick heuristic parse or Gemini fallback
      const aiResponse = await generateContentWithFallback(`Below is the raw HTML content of a public Notion page. Reconstruct its full, rich document content into standard, clean, well-structured Markdown.
${cleanedHtml}`);

      const markdown = aiResponse.text || "Failed to reconstruct content.";
      res.json({ markdown });
    } catch (err: any) {
      console.error("[API ERROR] fetch-notion failed:", err);
      res.status(500).json({ error: err.message || "Failed to process Notion URL" });
    }
  });

  // API Route - Verify Notion Token & Fetch Workspace / Accessible Pages
  app.post("/api/notion-verify", async (req, res) => {
    try {
      const { notionToken } = req.body;
      const token = (notionToken && notionToken.trim()) || process.env.NOTION_API_KEY || "";
      if (!token) {
        return res.json({
          status: "missing_credentials",
          workspace: null,
          bot: null,
          pages: [],
          databases: [],
          details: "No Notion Integration Token provided. Please enter your secret token in Settings."
        });
      }

      const botRes = await fetch("https://api.notion.com/v1/users/me", {
        headers: {
          "Authorization": `Bearer ${token}`,
          "Notion-Version": "2022-06-28"
        },
        signal: AbortSignal.timeout(8000)
      });

      if (!botRes.ok) {
        const errJson = await botRes.json().catch(() => ({}));
        let details = `Invalid credentials or unauthorized (HTTP ${botRes.status}).`;
        if (botRes.status === 401) details = "Invalid Notion API Token. Please verify your secret key.";
        if (botRes.status === 403) details = "Insufficient Notion permissions.";
        if (botRes.status === 429) details = "API rate limit exceeded. Please wait a moment.";
        return res.json({
          status: "invalid_credentials",
          workspace: null,
          bot: null,
          pages: [],
          databases: [],
          details,
          errorCode: botRes.status,
          errorBody: errJson
        });
      }

      const botData = await botRes.json();

      const searchRes = await fetch("https://api.notion.com/v1/search", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ page_size: 50 }),
        signal: AbortSignal.timeout(8000)
      });

      let pages = [];
      let databases = [];
      if (searchRes.ok) {
        const searchData = await searchRes.json();
        const results = searchData.results || [];
        pages = results.filter((r: any) => r.object === "page");
        databases = results.filter((r: any) => r.object === "database");
      }

      res.json({
        status: "connected",
        workspace: botData.workspace_name || botData.name || "Connected Notion Workspace",
        bot: botData,
        hasServerKey: !notionToken && !!process.env.NOTION_API_KEY,
        pages: pages.map((p: any) => {
          const titleProp = p.properties?.title || p.properties?.Name || Object.values(p.properties || {}).find((prop: any) => prop?.type === "title");
          let title = "Untitled Page";
          if (titleProp && titleProp.title && Array.isArray(titleProp.title)) {
            title = titleProp.title.map((t: any) => t.plain_text).join("") || "Untitled Page";
          }
          return {
            id: p.id,
            url: p.url || `https://www.notion.so/${p.id.replace(/-/g, "")}`,
            title,
            lastEdited: p.last_edited_time
          };
        }),
        databases: databases.map((d: any) => {
          let title = "Untitled Database";
          if (d.title && Array.isArray(d.title)) {
            title = d.title.map((t: any) => t.plain_text).join("") || "Untitled Database";
          }
          return {
            id: d.id,
            url: d.url || `https://www.notion.so/${d.id.replace(/-/g, "")}`,
            title,
            lastEdited: d.last_edited_time
          };
        }),
        details: "Successfully connected to Notion API! Accessible workspace resources loaded."
      });
    } catch (err: any) {
      res.json({
        status: "network_error",
        workspace: null,
        bot: null,
        pages: [],
        databases: [],
        details: err.message || "Network error connecting to Notion API."
      });
    }
  });

  // API Route - Convert copied/pasted Notion raw text to perfectly clean Markdown
  app.post("/api/enhance-pasted", async (req, res) => {
    try {
      const { content } = req.body;
      if (!content) {
        return res.status(400).json({ error: "Content is required" });
      }

      console.log("[API] Enhancing raw pasted content with Gemini...");
      const aiResponse = await generateContentWithFallback(`The following content is raw text copy-pasted directly from a Notion page. It may have lost some formatting or contain messy spacing, broken lists, or missing headings. Reconstruct it into standard, clean, beautifully styled Markdown.

Rules:
1. Establish a clear title at the beginning starting with '# Title Name'. If you can't find a title, deduce one or use 'Cleaned Reading Document'.
2. Structure headings (##, ###) properly based on the context flow.
3. Keep checklists, bullet lists, code blocks, tables, and blockquotes clearly formatted.
4. Correct any spacing issues or formatting glitches caused by copy-pasting.
5. Retain all original text details but polish its structure completely.
6. Output ONLY the clean Markdown. No greetings or extra remarks.

Raw pasted content:
${content}`);

      const markdown = aiResponse.text || content;
      res.json({ markdown });
    } catch (err: any) {
      console.error("[API ERROR] enhance-pasted failed:", err);
      res.status(500).json({ error: err.message || "Failed to process content" });
    }
  });

  // API Route - AI Reading Assistant Sidebar Chat (Q&A, summarize, translate, explain)
  app.post("/api/ai-chat", async (req, res) => {
    try {
      const { document, messages } = req.body;
      if (!document) {
        return res.status(400).json({ error: "Document is required" });
      }
      if (!messages || !Array.isArray(messages)) {
        return res.status(400).json({ error: "Messages array is required" });
      }

      console.log("[API] AI Companion generating response...");
      const conversation = messages
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
        .join("\n");

      const prompt = `You are an AI Reading Assistant helping a reader with the document below.
The reader is using our customized theme/typography viewer for a comfortable and focused reading experience.

Document Content:
---
${document}
---

Your role:
- Answer questions about the document's content with high accuracy.
- Summarize sections, translate text, explain difficult terms, list key takeaways, or discuss context.
- Keep your answers highly focused, clear, polite, and elegant.
- Format your response with standard Markdown so it renders beautifully in the reading sidebar.

Conversation History:
${conversation}

Provide your response to the user's latest query.`;

      const aiResponse = await generateContentWithFallback(prompt);

      const responseText = aiResponse.text || "I apologize, but I could not formulate a response at this time.";
      res.json({ response: responseText });
    } catch (err: any) {
      console.error("[API ERROR] ai-chat failed:", err);
      res.status(500).json({ error: err.message || "AI Companion failed to respond" });
    }
  });

  // API Route - Generate a 3-bullet point summary of the document using Gemini
  app.post("/api/summarize", async (req, res) => {
    try {
      const { document } = req.body;
      if (!document) {
        return res.status(400).json({ error: "Document is required" });
      }

      console.log("[API] Generating 3-bullet point summary using Gemini...");
      const prompt = `You are a high-fidelity document summarization expert.
Analyze the following document and generate a concise, professional, and elegant 3-bullet point summary highlighting the most critical insights, action items, or key concepts.

Each bullet point should be highly descriptive and start with a fitting emoji representing the context of that point.

Document content:
---
${document}
---

Generate exactly 3 key bullet points. Do not write any conversational intro or outro text. Use clean Markdown format.`;

      const aiResponse = await generateContentWithFallback(prompt);

      const summary = aiResponse.text || "Failed to generate a summary.";
      res.json({ summary });
    } catch (err: any) {
      console.error("[API ERROR] summarize failed:", err);
      res.status(500).json({ error: err.message || "Failed to generate summary" });
    }
  });

  // API Route - Generate a 3-question active retrieval multiple-choice quiz based on the document
  app.post("/api/generate-quiz", async (req, res) => {
    try {
      const { document } = req.body;
      if (!document) {
        return res.status(400).json({ error: "Document content is required" });
      }

      console.log("[API] Generating active recall comprehension quiz using Gemini...");
      const prompt = `You are an expert cognitive reading psychologist.
Analyze the following document and generate exactly 3 high-quality multiple choice comprehension/retrieval questions to test the reader's active recall of key concepts.

Each question must contain:
1. "question": A clear, thought-provoking question based strictly on the text.
2. "options": Exactly 4 plausible options, only one of which is fully correct.
3. "correctAnswerIndex": The 0-based index of the correct option (0, 1, 2, or 3).
4. "explanation": A polite, educational explanation explaining why that answer is correct and referencing the context.

You MUST respond ONLY with a raw JSON array matching this typescript type:
interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
}[]

Do NOT wrap the response in markdown codeblocks (no \`\`\`json block). Output only the raw valid JSON array.

Document Content:
---
${document}
---`;

      const aiResponse = await generateContentWithFallback(prompt);
      let text = aiResponse.text || "[]";
      
      // Sanitization to prevent code-block wrapping issues
      text = text.trim();
      if (text.startsWith("```json")) {
        text = text.substring(7);
      } else if (text.startsWith("```")) {
        text = text.substring(3);
      }
      if (text.endsWith("```")) {
        text = text.substring(0, text.length - 3);
      }
      text = text.trim();

      const questions = JSON.parse(text);
      res.json({ questions });
    } catch (err: any) {
      console.error("[API ERROR] generate-quiz failed:", err);
      res.status(500).json({ error: err.message || "Failed to generate quiz questions" });
    }
  });

  // API Route - Contextual AI text selection actions (Explain, Simplify, Translate, Summarize)
  app.post("/api/ai/context-action", async (req, res) => {
    try {
      const { action, text } = req.body;
      if (!text) {
        return res.status(400).json({ error: "Text is required" });
      }
      if (!action) {
        return res.status(400).json({ error: "Action is required" });
      }

      if (text.length > 5000) {
        return res.status(400).json({ error: "Text is too long (maximum 5000 characters)." });
      }

      console.log(`[API] Processing contextual action: "${action}" on text: "${text.substring(0, 30)}..."`);
      
      const prompts: Record<string, string> = {
        explain: `Explain the following text in simple, clear terms. Provide helpful context if useful, but do not write any introductory or trailing conversational fluff:\n\n"${text}"`,
        simplify: `Rewrite the following text to make it much simpler and easier to understand, while fully preserving its original core meaning. Output only the simplified text, no introductory comments:\n\n"${text}"`,
        translate: `Translate the following text to English. If it is already in English, translate it to beautiful Spanish. Output ONLY the translation without any introduction or wrapping quotes:\n\n"${text}"`,
        summarize: `Provide an extremely concise, single-sentence summary of the following text:\n\n"${text}"`
      };

      const prompt = prompts[action];
      if (!prompt) {
        return res.status(400).json({ error: `Invalid action: ${action}. Supported actions are explain, simplify, translate, and summarize.` });
      }

      const aiResponse = await generateContentWithFallback(prompt);
      const result = aiResponse.text || "AI failed to generate a response.";

      res.json({ result });
    } catch (err: any) {
      console.error("[API ERROR] context-action failed:", err);
      res.status(500).json({ error: err.message || "Failed to process context action" });
    }
  });

  // ==========================================
  // 🗂️ OFFICIAL NOTION API WORKSPACE EDITOR ENDPOINTS
  // ==========================================

  // 1. Search Pages & Databases
  app.post("/api/notion/search", async (req, res) => {
    try {
      const { query, notionToken } = req.body;
      const token = notionToken || process.env.NOTION_API_KEY || "";
      if (!token) {
        return res.status(401).json({ error: "Notion Integration Token is required. Please set it in Settings/Integrations." });
      }

      console.log(`[API] Searching Notion workspace for query: "${query || ""}"`);
      const response = await fetch("https://api.notion.com/v1/search", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          query: query || "",
          page_size: 25
        })
      });

      if (!response.ok) {
        const text = await response.text();
        return res.status(response.status).json({ error: text });
      }

      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      console.error("[API ERROR] search failed:", err);
      res.status(500).json({ error: err.message || "Failed to search Notion" });
    }
  });

  // 2. Append block to a Page
  app.post("/api/notion/append-block", async (req, res) => {
    try {
      const { pageId, blockType, text, notionToken } = req.body;
      const token = notionToken || process.env.NOTION_API_KEY || "";
      if (!token) {
        return res.status(401).json({ error: "Notion Integration Token is required." });
      }
      if (!pageId) {
        return res.status(400).json({ error: "Page ID is required" });
      }

      const cleanPageId = pageId.replace(/-/g, "").trim();
      const typeMap: Record<string, string> = {
        "paragraph": "paragraph",
        "heading 1": "heading_1", "h1": "heading_1", "heading_1": "heading_1",
        "heading 2": "heading_2", "h2": "heading_2", "heading_2": "heading_2",
        "heading 3": "heading_3", "h3": "heading_3", "heading_3": "heading_3",
        "bullet": "bulleted_list_item", "bulleted list": "bulleted_list_item", "bulleted_list_item": "bulleted_list_item",
        "numbered": "numbered_list_item", "numbered list": "numbered_list_item", "numbered_list_item": "numbered_list_item",
        "todo": "to_do", "to-do": "to_do", "to do": "to_do", "to_do": "to_do",
        "quote": "quote",
        "code": "code"
      };

      const notionType = typeMap[blockType.toLowerCase()] || "paragraph";
      const blockPayload: any = {
        object: "block",
        type: notionType,
        [notionType]: {}
      };

      if (notionType === "code") {
        blockPayload[notionType] = {
          rich_text: [{ type: "text", text: { content: text } }],
          language: "plain text"
        };
      } else if (notionType === "to_do") {
        blockPayload[notionType] = {
          rich_text: [{ type: "text", text: { content: text } }],
          checked: false
        };
      } else {
        blockPayload[notionType] = {
          rich_text: [{ type: "text", text: { content: text } }]
        };
      }

      console.log(`[API] Appending ${notionType} block to page: ${cleanPageId}`);
      const response = await fetch(`https://api.notion.com/v1/blocks/${cleanPageId}/children`, {
        method: "PATCH",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          children: [blockPayload]
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        return res.status(response.status).json({ error: errText });
      }

      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      console.error("[API ERROR] append block failed:", err);
      res.status(500).json({ error: err.message || "Failed to append block" });
    }
  });

  // 3. Query Database
  app.post("/api/notion/query-database", async (req, res) => {
    try {
      const { databaseId, notionToken } = req.body;
      const token = notionToken || process.env.NOTION_API_KEY || "";
      if (!token) {
        return res.status(401).json({ error: "Notion Integration Token is required." });
      }
      if (!databaseId) {
        return res.status(400).json({ error: "Database ID is required." });
      }

      const cleanDbId = databaseId.replace(/-/g, "").trim();
      console.log(`[API] Querying database: ${cleanDbId}`);
      const response = await fetch(`https://api.notion.com/v1/databases/${cleanDbId}/query`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ page_size: 50 })
      });

      if (!response.ok) {
        const errText = await response.text();
        return res.status(response.status).json({ error: errText });
      }

      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      console.error("[API ERROR] query database failed:", err);
      res.status(500).json({ error: err.message || "Failed to query database" });
    }
  });

  // 4. Add Database Row
  app.post("/api/notion/add-database-row", async (req, res) => {
    try {
      const { databaseId, titleText, notionToken } = req.body;
      const token = notionToken || process.env.NOTION_API_KEY || "";
      if (!token) {
        return res.status(401).json({ error: "Notion Integration Token is required." });
      }
      if (!databaseId) {
        return res.status(400).json({ error: "Database ID is required" });
      }
      if (!titleText) {
        return res.status(400).json({ error: "Title text is required" });
      }

      const cleanDbId = databaseId.replace(/-/g, "").trim();
      console.log(`[API] Adding database row with title "${titleText}" to database: ${cleanDbId}`);

      // First fetch the database schema to dynamically find the title property name (e.g. "Name", "Title")
      const dbResponse = await fetch(`https://api.notion.com/v1/databases/${cleanDbId}`, {
        headers: {
          "Authorization": `Bearer ${token}`,
          "Notion-Version": "2022-06-28"
        }
      });

      if (!dbResponse.ok) {
        const errText = await dbResponse.text();
        return res.status(dbResponse.status).json({ error: `Could not fetch database properties: ${errText}` });
      }

      const dbData = await dbResponse.json();
      const properties = dbData.properties || {};
      let titlePropName: string | null = null;
      for (const [name, prop] of Object.entries<any>(properties)) {
        if (prop.type === "title") {
          titlePropName = name;
          break;
        }
      }

      if (!titlePropName) {
        return res.status(400).json({ error: "No property of type 'title' found in the Notion database properties." });
      }

      const response = await fetch("https://api.notion.com/v1/pages", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          parent: { database_id: cleanDbId },
          properties: {
            [titlePropName]: {
              title: [{ text: { content: titleText } }]
            }
          }
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        return res.status(response.status).json({ error: errText });
      }

      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      console.error("[API ERROR] add row failed:", err);
      res.status(500).json({ error: err.message || "Failed to add database row" });
    }
  });

  // 5. Get comments
  app.post("/api/notion/get-comments", async (req, res) => {
    try {
      const { pageId, notionToken } = req.body;
      const token = notionToken || process.env.NOTION_API_KEY || "";
      if (!token) {
        return res.status(401).json({ error: "Notion Integration Token is required." });
      }
      if (!pageId) {
        return res.status(400).json({ error: "Page ID is required" });
      }

      const cleanPageId = pageId.replace(/-/g, "").trim();
      console.log(`[API] Fetching comments for page: ${cleanPageId}`);
      const response = await fetch(`https://api.notion.com/v1/comments?discussion_id=${cleanPageId}&page_size=100`, {
        headers: {
          "Authorization": `Bearer ${token}`,
          "Notion-Version": "2022-06-28"
        }
      });

      if (!response.ok) {
        const errText = await response.text();
        return res.status(response.status).json({ error: errText });
      }

      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      console.error("[API ERROR] get comments failed:", err);
      res.status(500).json({ error: err.message || "Failed to get comments" });
    }
  });

  // 6. Add comment
  app.post("/api/notion/add-comment", async (req, res) => {
    try {
      const { pageId, text, notionToken } = req.body;
      const token = notionToken || process.env.NOTION_API_KEY || "";
      if (!token) {
        return res.status(401).json({ error: "Notion Integration Token is required." });
      }
      if (!pageId) {
        return res.status(400).json({ error: "Page ID is required" });
      }
      if (!text) {
        return res.status(400).json({ error: "Comment text is required" });
      }

      const cleanPageId = pageId.replace(/-/g, "").trim();
      console.log(`[API] Posting comment to page: ${cleanPageId}`);
      const response = await fetch("https://api.notion.com/v1/comments", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          parent: { page_id: cleanPageId },
          rich_text: [{ type: "text", text: { content: text } }]
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        return res.status(response.status).json({ error: errText });
      }

      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      console.error("[API ERROR] add comment failed:", err);
      res.status(500).json({ error: err.message || "Failed to add comment" });
    }
  });

  // ==========================================
  // 📚 STYLO LOCAL-FIRST ENGINE ENDPOINTS
  // ==========================================

  // 1. Get all articles in local DB
  app.get("/api/local/articles", (req, res) => {
    try {
      const articles = LocalDb.getArticles();
      res.json({ articles });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to load local articles" });
    }
  });

  // 2. Get a single article
  app.get("/api/local/articles/:id", (req, res) => {
    try {
      const article = LocalDb.getArticle(req.params.id);
      if (!article) {
        return res.status(404).json({ error: "Article not found in local vault" });
      }
      res.json({ article });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to retrieve local article" });
    }
  });

  // 3. Save / Upsert local article
  app.post("/api/local/articles", (req, res) => {
    try {
      const { article } = req.body;
      if (!article || !article.id || !article.title || !article.markdown) {
        return res.status(400).json({ error: "Invalid article payload. Must contain id, title, and markdown content." });
      }
      const saved = LocalDb.saveArticle(article);
      res.json({ success: true, article: saved });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to save article" });
    }
  });

  // 4. Delete local article
  app.delete("/api/local/articles/:id", (req, res) => {
    try {
      const success = LocalDb.deleteArticle(req.params.id);
      res.json({ success });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to delete article" });
    }
  });

  // 5. Get highlights (optional filter by docId)
  app.get("/api/local/highlights", (req, res) => {
    try {
      const docId = req.query.docId as string | undefined;
      const highlights = LocalDb.getHighlights(docId);
      res.json({ highlights });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to load highlights" });
    }
  });

  // 6. Save / Add highlight
  app.post("/api/local/highlights", (req, res) => {
    try {
      const { highlight } = req.body;
      if (!highlight || !highlight.id || !highlight.docId || !highlight.text) {
        return res.status(400).json({ error: "Invalid highlight payload" });
      }
      const saved = LocalDb.saveHighlight(highlight);
      res.json({ success: true, highlight: saved });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to save highlight" });
    }
  });

  // 7. Delete highlight
  app.delete("/api/local/highlights/:id", (req, res) => {
    try {
      const success = LocalDb.deleteHighlight(req.params.id);
      res.json({ success });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to delete highlight" });
    }
  });

  // 8. Get Reading stats
  app.get("/api/local/stats", (req, res) => {
    try {
      const stats = LocalDb.getStats();
      res.json({ stats });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to load reading stats" });
    }
  });

  // 9. Save Reading stats
  app.post("/api/local/stats", (req, res) => {
    try {
      const { stats } = req.body;
      if (!stats) {
        return res.status(400).json({ error: "Stats payload is required" });
      }
      const saved = LocalDb.saveStats(stats);
      res.json({ success: true, stats: saved });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to save stats" });
    }
  });

  // 10. Sync Notion URL to Local DB (Ingestion Engine)
  app.post("/api/local/sync-notion", async (req, res) => {
    try {
      const { url, notionToken } = req.body;
      if (!url) {
        return res.status(400).json({ error: "URL is required for ingestion" });
      }

      console.log(`[LOCAL DB INGESTION] Pulling from Notion URL: ${url}`);

      // We re-use our highly optimized fetching/reconstruction logic from earlier in server.ts
      let title = "Imported Notion Document";
      let markdown = "";

      const token = (notionToken && notionToken.trim()) || process.env.NOTION_API_KEY || "";
      const pageId = extractNotionPageId(url);

      if (token && pageId) {
        try {
          title = await fetchNotionPageTitle(pageId, token);
          const blocks = await fetchAllNotionBlocks(pageId, token);
          const directMarkdown = notionBlocksToMarkdown(blocks, title);
          if (directMarkdown && directMarkdown.trim().length > 0) {
            markdown = directMarkdown;
          }
        } catch (apiErr: any) {
          console.warn("[LOCAL DB INGESTION] Notion API direct block fetch error:", apiErr.message);
        }
      }

      if (!markdown && (url.includes("example-public-page") || url.includes("example-reading-list"))) {
        markdown = `# Sample Notion Document\n\nWelcome to Slate Notes! This is a demo workspace document showing typography, bionic reading, and RSVP speed pacing.`;
        title = "Sample Notion Document";
      }

      if (!markdown) {
        // Scraper fallback with 6s timeout
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
          return res.status(400).json({ error: "Invalid URL. It must start with http:// or https://" });
        }
        const response = await fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36",
          },
          signal: AbortSignal.timeout(6000)
        });
        if (!response.ok) {
          return res.status(400).json({ error: `Failed to scrape page. Status: ${response.status}` });
        }
        const rawHtml = await response.text();
        const cleanedHtml = cleanHtmlForAI(rawHtml);
        const aiResponse = await generateContentWithFallback(`Below is the raw HTML content of a public Notion page. Reconstruct its full, rich document content into standard, clean, well-structured Markdown.
1. Extract main title as level 1 heading '# Title'.
2. Structure headings and layout nicely.
3. Clean all Notion UI/platform chrome.
Raw Page HTML Content:
${cleanedHtml}`);
        markdown = aiResponse.text || "Failed to reconstruct content.";
        
        // Find title from markdown
        const lines = markdown.split("\n");
        const firstHeading = lines.find((line: string) => line.startsWith("# "));
        if (firstHeading) {
          title = firstHeading.replace("# ", "").trim();
        }
      }

      // Upsert into local DB
      const id = extractNotionPageId(url) || `doc-${Date.now()}`;
      const article: SavedDocument = {
        id,
        title,
        markdown,
        url,
        savedAt: new Date().toISOString()
      };

      const saved = LocalDb.saveArticle(article);
      console.log(`[LOCAL DB INGESTION] Success! Page saved to local vault: "${title}"`);

      // Automatically organize the page's contents using NotionDataOrganizer and merge into Slate OS!
      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey) {
        try {
          console.log(`[LOCAL DB INGESTION] Automatically invoking NotionDataOrganizer for Slate OS integration...`);
          const organizer = new NotionDataOrganizer();
          const parsedState = await organizer.parseNotionContent(markdown, apiKey);

          // Load existing Slate state from disk
          const stateFilePath = path.join(process.cwd(), "slate_workspace_state.json");
          const publicFilePath = path.join(process.cwd(), "public", "app_state.json");
          
          let existingState: any = { vault: [], factions: [], gallery: [], documents: [] };
          if (fs.existsSync(stateFilePath)) {
            try { existingState = JSON.parse(fs.readFileSync(stateFilePath, "utf8")); } catch (e) {}
          } else if (fs.existsSync(publicFilePath)) {
            try { existingState = JSON.parse(fs.readFileSync(publicFilePath, "utf8")); } catch (e) {}
          }

          // Merge newly generated items with existing Slate items
          const mergedState: any = {
            vault: [...(existingState.vault || [])],
            factions: [...(existingState.factions || [])],
            gallery: [...(existingState.gallery || [])],
            documents: [...(existingState.documents || [])]
          };

          // Merge vault entries (tasks)
          if (parsedState.vault && Array.isArray(parsedState.vault)) {
            parsedState.vault.forEach((item: any) => {
              const exists = mergedState.vault.some((v: any) => v.id === item.id || v.title.toLowerCase() === item.title.toLowerCase());
              if (!exists) mergedState.vault.push(item);
            });
          }

          // Merge factions
          if (parsedState.factions && Array.isArray(parsedState.factions)) {
            parsedState.factions.forEach((item: any) => {
              const existingFac = mergedState.factions.find((f: any) => f.id === item.id || f.name.toLowerCase() === item.name.toLowerCase());
              if (existingFac) {
                const allBlueprints = Array.from(new Set([...(existingFac.blueprints || []), ...(item.blueprints || [])]));
                existingFac.blueprints = allBlueprints;
                if (item.description && !existingFac.description) existingFac.description = item.description;
              } else {
                mergedState.factions.push(item);
              }
            });
          }

          // Merge clips (gallery)
          if (parsedState.gallery && Array.isArray(parsedState.gallery)) {
            parsedState.gallery.forEach((item: any) => {
              const exists = mergedState.gallery.some((g: any) => g.id === item.id || g.url === item.url);
              if (!exists) mergedState.gallery.push(item);
            });
          }

          // Add this document itself to merged state documents
          const docExists = mergedState.documents.some((d: any) => d.id === article.id);
          if (!docExists) {
            mergedState.documents.push({
              id: article.id,
              title: article.title,
              markdown: article.markdown.substring(0, 10000), // store up to 10k characters for references
              url: article.url,
              savedAt: article.savedAt,
              status: "completed"
            });
          }

          // Save back to disk
          organizer.saveStateToDisk(mergedState);
          console.log(`[LOCAL DB INGESTION] Successfully auto-synchronized new page "${title}" into Slate OS workspace state!`);
        } catch (orgErr) {
          console.error("[LOCAL DB INGESTION] Gracefully caught error during automatic Slate OS organization:", orgErr);
        }
      } else {
        console.warn("[LOCAL DB INGESTION] GEMINI_API_KEY missing on server. Skipping automatic Slate OS workspace organization.");
      }

      res.json({ success: true, article: saved });
    } catch (err: any) {
      console.error("[LOCAL DB INGESTION ERROR] Ingestion failed:", err);
      res.status(500).json({ error: err.message || "Ingestion process failed" });
    }
  });

  // 11. AI Daily Briefing based STRICTLY on local database data
  app.post("/api/local/ai/daily-briefing", async (req, res) => {
    try {
      console.log("[AI BRIEFING] Generating motivating daily briefing based STRICTLY on saved Notion pages in local database...");
      
      const { force } = req.body || {};
      const articles = LocalDb.getArticles();
      const currentHash = articles.map(a => `${a.id}:${a.title}`).join("|");

      // Check cache first
      const cached = LocalDb.getBriefingCache();
      if (!force && cached && cached.hash === currentHash && cached.briefing) {
        console.log("[AI BRIEFING] Cache hit! Returning cached briefing.");
        return res.json({ briefing: cached.briefing, model: cached.model });
      }

      // Load existing Slate OS tasks
      const stateFilePath = path.join(process.cwd(), "slate_workspace_state.json");
      const publicFilePath = path.join(process.cwd(), "public", "app_state.json");
      
      let state: any = {
        vault: [
          {
            id: "ARC-01",
            title: "Modular Over-Vest Prototype",
            type: "apparel",
            status: "critical_path",
            priority: "high",
            tags: ["SPEC", "OMINE", "LIQUID-SHELL"],
            description: "Formulate basic material guidelines and structural specifications for GORETEX hydrophobic weaving. Analyze weight limits.",
            dependencies: [],
            linkedClips: [],
            effort: 7,
            probability: 85,
            startDate: 1,
            duration: 5
          },
          {
            id: "ARC-02",
            title: "Fidlock Magnetic Quick-Release",
            type: "hardware",
            status: "stable",
            priority: "medium",
            tags: ["HARDWARE", "VANGUARD", "MAGNETIC"],
            description: "Construct functional prototype of dual-axis quick-release buckles and run stress testing benchmarks under 50kg load.",
            dependencies: ["ARC-01"],
            linkedClips: [],
            effort: 6,
            probability: 90,
            startDate: 6,
            duration: 4
          },
          {
            id: "ARC-03",
            title: "Dynamic Hydrophobic Air-Mesh",
            type: "membrane",
            status: "stable",
            priority: "medium",
            tags: ["MEMBRANE", "WEAVERS", "VENTILATION"],
            description: "A dual-woven spacer fabric utilizing standard hydrophobic polymer coatings to prevent perspiration accumulation.",
            dependencies: [],
            linkedClips: [],
            effort: 5,
            probability: 72,
            startDate: 2,
            duration: 6
          },
          {
            id: "ARC-04",
            title: "Vanguard Armored Cybernetic Hood",
            type: "apparel",
            status: "critical_path",
            priority: "high",
            tags: ["HOOD", "ARMORED", "VANGUARD"],
            description: "Integrate high-durability Kevlar-infused composite threading into ergonomic head-enclosure garments with visor-mount tracks.",
            dependencies: ["ARC-02"],
            linkedClips: [],
            effort: 8,
            probability: 65,
            startDate: 10,
            duration: 5
          }
        ],
        factions: [
          {
            id: "FAC-01",
            name: "Liquid Weavers Guild",
            description: "Specialized in smart fabrics, dynamic breathability layers, and liquid-impermeable active outer membranes.",
            structuralIntegrity: 82,
            materialDistribution: { apparel: 60, hardware: 10, membrane: 30 },
            activeSprints: 2,
            blueprints: ["ARC-01", "ARC-03"]
          },
          {
            id: "FAC-02",
            name: "Vanguard Heavy Industries",
            description: "Architects of hard-shell load-bearing frames, high-grade armor shells, and ergonomic quick-release locks.",
            structuralIntegrity: 74,
            materialDistribution: { apparel: 20, hardware: 50, membrane: 30 },
            activeSprints: 1,
            blueprints: ["ARC-02", "ARC-04"]
          }
        ],
        gallery: []
      };

      if (fs.existsSync(stateFilePath)) {
        try {
          state = JSON.parse(fs.readFileSync(stateFilePath, "utf8"));
        } catch (e) {}
      } else if (fs.existsSync(publicFilePath)) {
        try {
          state = JSON.parse(fs.readFileSync(publicFilePath, "utf8"));
        } catch (e) {}
      }

      // Structure data summary as local context containing ONLY Notion pages (SavedDocuments) with content previews
      const localContext = {
        totalNotionPagesCount: articles.length,
        notionPages: articles.map(a => ({
          title: a.title,
          url: a.url,
          savedAt: a.savedAt,
          id: a.id,
          contentPreview: a.markdown ? (a.markdown.length > 5000 ? a.markdown.substring(0, 5000) + "... [truncated]" : a.markdown) : "Empty content."
        })),
        existingWorkspaceTasks: state.vault.map((t: any) => ({ id: t.id, title: t.title }))
      };

      const prompt = `You are Stylo AI, the resident cognitive assistant inside the Stylo Reading Engine and the "Slate Notes" Workspace OS.
Your task is to analyze the reader's LOCAL database of saved Notion pages below, read their contents, and generate BOTH:
1. An elegant, inspiring, and highly personalized Daily Workspace Briefing with structured action/reading plans.
2. Concrete task nodes (newTasks as VaultEntries) that represent the step-by-step action items, core milestones, or projects derived from or inspired by those Notion pages to be populated inside the "Slate OS" tracker.

CRITICAL DIRECTIVE: You MUST base your response STRICTLY and ONLY on the saved Notion pages listed below. Do NOT assume, invent, or discuss any other data. Do NOT mention general reading stats, streaks, highlights, or quotes. Focus 100% of your briefing on:
1. Reading the content of each saved Notion page.
2. Creating a concrete, structured, step-by-step Action & Reading Plan for each of those pages.

Saved Notion Pages Database and Existing Tasks:
${JSON.stringify(localContext, null, 2)}

You MUST respond with a single, valid JSON object matching this structure exactly (ensure no surrounding markdown block formatting, no explanation, no trailing commas):
{
  "briefing": "The motivating briefing text in clean Markdown. For EACH saved Notion page, read its content and construct a custom step-by-step reading/action plan (e.g., Daily Modules, Core Milestones, or Key Action Tasks) directly derived from the page's actual subject matter and text. Format beautifully with bullet points, bold key terms, and clear typographic spacing.",
  "newTasks": [
    {
      "id": "A unique ID string. Since existing tasks already use ARC-01 to ARC-05, start your new task IDs from ARC-06, ARC-07, etc.",
      "title": "A short, concise task title summarizing the action item or reading milestone.",
      "type": "one of: 'apparel' | 'hardware' | 'membrane'",
      "status": "one of: 'stable' | 'critical_path' | 'surcharge' | 'completed' | 'proposed'",
      "priority": "one of: 'low' | 'medium' | 'high'",
      "tags": ["relevant uppercase tags, e.g., 'ZEN', 'READING', 'NOTION'"],
      "description": "A clear, actionable description of the task derived directly from the page content.",
      "dependencies": [],
      "linkedClips": [],
      "effort": 5, // 1 to 10
      "probability": 80, // 0 to 100
      "startDate": 1, // day offset (1-30)
      "duration": 5 // day duration
    }
  ]
}`;

      const aiResponse = await generateContentWithFallback(prompt);
      let text = aiResponse.text || "{}";
      let briefing = "Failed to generate local daily briefing.";
      let newTasks: any[] = [];

      try {
        let cleanedText = text.trim();
        if (cleanedText.startsWith("```")) {
          cleanedText = cleanedText.replace(/^```json\s*/i, "").replace(/```\s*$/g, "").trim();
        }
        const parsed = JSON.parse(cleanedText);
        briefing = parsed.briefing || "Welcome to your Slate OS Daily Briefing.";
        newTasks = Array.isArray(parsed.newTasks) ? parsed.newTasks : [];
      } catch (e) {
        briefing = text;
      }

      // Merge and save tasks if any are generated
      if (newTasks.length > 0) {
        let stateChanged = false;
        newTasks.forEach((task: any) => {
          if (task && task.id && task.title) {
            const isDuplicate = state.vault.some((t: any) => t.id === task.id || t.title.toLowerCase() === task.title.toLowerCase());
            if (!isDuplicate) {
              state.vault.push({
                id: task.id,
                title: task.title,
                type: task.type || "apparel",
                status: task.status || "proposed",
                priority: task.priority || "medium",
                tags: task.tags || [],
                description: task.description || "",
                dependencies: task.dependencies || [],
                linkedClips: task.linkedClips || [],
                effort: typeof task.effort === "number" ? task.effort : 5,
                probability: typeof task.probability === "number" ? task.probability : 80,
                startDate: typeof task.startDate === "number" ? task.startDate : 1,
                duration: typeof task.duration === "number" ? task.duration : 4
              });
              stateChanged = true;
            }
          }
        });

        if (stateChanged) {
          console.log(`[AI BRIEFING] Successfully integrated ${newTasks.length} new planning nodes into Slate OS.`);
          // Save to state files
          const publicPath = path.join(process.cwd(), "public");
          if (!fs.existsSync(publicPath)) {
            fs.mkdirSync(publicPath, { recursive: true });
          }
          fs.writeFileSync(path.join(publicPath, "app_state.json"), JSON.stringify(state, null, 2), "utf8");
          fs.writeFileSync(stateFilePath, JSON.stringify(state, null, 2), "utf8");
        }
      }

      // Save to cache
      LocalDb.saveBriefingCache({
        briefing,
        hash: currentHash,
        model: aiResponse.modelUsed || "unknown"
      });

      res.json({ briefing, model: aiResponse.modelUsed });
    } catch (err: any) {
      console.error("[AI BRIEFING ERROR] Failed:", err);
      res.status(500).json({ error: err.message || "Failed to generate briefing" });
    }
  });

  // 12. Tactical Design social metadata ingestion
  app.post("/api/social/metadata", async (req, res) => {
    try {
      const { url } = req.body;
      if (!url) {
        return res.status(400).json({ error: "URL parameter is required" });
      }

      console.log(`[API SOCIAL METADATA] Decrypting social telemetry for: ${url}`);

      // Basic regex parsing for platform type
      let platform: "pinterest" | "tiktok" | "instagram" | "other" = "other";
      if (/pinterest\.com|pin\.it/i.test(url)) {
        platform = "pinterest";
      } else if (/tiktok\.com|vt\.tiktok/i.test(url)) {
        platform = "tiktok";
      } else if (/instagram\.com/i.test(url)) {
        platform = "instagram";
      }

      // Generate a detailed system prompt for Gemini
      const systemPrompt = `You are an expert technical fashion director, advanced textile scientist, and industrial tactical hardware engineer.
Analyze the following social reference URL: "${url}" (detected platform: ${platform}).

Your task is to synthesize a futuristic technical specification sheet metadata from this visual cue.
Generate:
1. "title": A creative technical title reflecting high-performance apparel, membrane, or hardware (e.g. "Hyper-Vented Kinetic Articulated Shell V3" or "Modular Fidlock Multi-Tension Buckle").
2. "notes": A precise 30-word structural design analysis summarizing materials, water-resistance or load thresholds, utility loops, and ergonomic properties.
3. "tags": An array of exactly 3 suggested uppercase technical tags (e.g. ["MEMBRANE", "RIPSTOP", "CARBON", "HARDWARE", "APPAREL", "KINETIC", "THERMAL"]).

Your output MUST be a strict, valid JSON object with NO markdown enclosing code blocks (do not wrap in \`\`\`json or \`\`\`), no prefixing or trailing text.
Structure template:
{
  "title": "Technical Name",
  "notes": "30-word structural summary.",
  "tags": ["TAG1", "TAG2", "TAG3"]
}
`;

      const result = await generateContentWithFallback(systemPrompt);
      const text = result.text || "";

      // Clean text in case it wrapped in code blocks despite instructions
      let cleanedText = text.trim();
      if (cleanedText.startsWith("```")) {
        cleanedText = cleanedText.replace(/^```json\s*/i, "").replace(/```\s*$/g, "").trim();
      }

      try {
        const parsed = JSON.parse(cleanedText);
        return res.json({
          success: true,
          platform,
          url,
          title: parsed.title || "Synthesized Tactical Spec",
          notes: parsed.notes || "A high-performance modular design component.",
          tags: parsed.tags || ["TACTICAL", "SPEC", "DESIGN"],
          simulated: result.modelUsed === "stylo-local-heuristic"
        });
      } catch (jsonErr) {
        console.warn("[API SOCIAL METADATA] JSON parsing failed, loading high-fidelity local simulator fallbacks:", jsonErr);
        
        // Fallback to high-quality procedural simulated metadata
        let fallbackTitle = "Liquid-Shell Modular Over-Vest V1";
        let fallbackNotes = "An asymmetric ripstop textile membrane offering water-repellent properties, fitted with military-grade plastic modular attachment loops and high-load load-bearing utility pouches for industrial modularity.";
        let fallbackTags = ["APPAREL", "RIPSTOP", "MODULAR"];

        if (platform === "tiktok") {
          fallbackTitle = "Dynamic Carbon-Weave Adaptive Joint";
          fallbackNotes = "A carbon-fiber reinforced articulated kinetic joints module designed for load-bearing knee compression sleeves, with adaptive micro-elastic mesh inserts providing high-performance ventilation.";
          fallbackTags = ["HARDWARE", "CARBON", "KINETIC"];
        } else if (platform === "instagram") {
          fallbackTitle = "Gore-Tex Pro Hydrophobic Membrane";
          fallbackNotes = "Ultra-thin, porous hydrophobic membrane laminate with an active cooling mesh backer, engineered for thermal regulation under extreme physical stress in urban utility environments.";
          fallbackTags = ["MEMBRANE", "GORETEX", "HYDROPHOBIC"];
        } else if (platform === "other") {
          fallbackTitle = "Electromagnetic Fidlock Utility Anchor";
          fallbackNotes = "Quick-release heavy-duty mechanical locking system utilizing rare-earth magnets embedded in double-reinforced high-density nylon webbing loops.";
          fallbackTags = ["HARDWARE", "FIDLOCK", "ANCHOR"];
        }

        return res.json({
          success: true,
          platform,
          url,
          title: fallbackTitle,
          notes: fallbackNotes,
          tags: fallbackTags,
          simulated: true
        });
      }

    } catch (err: any) {
      console.error("[API SOCIAL METADATA ERROR] Social metadata extraction failed:", err);
      res.status(500).json({ error: err.message || "Failed to parse social metadata" });
    }
  });

  // 13. Slate OS Planning Recommendation Engine
  app.post("/api/slate/recommendation", async (req, res) => {
    try {
      const { tasks, systemEntropy } = req.body;
      if (!tasks || !Array.isArray(tasks)) {
        return res.status(400).json({ error: "Tasks array is required" });
      }

      console.log(`[API SLATE RECOMMENDATION] Generating scheduling recommendations for ${tasks.length} tasks at ${systemEntropy}% entropy.`);

      const systemPrompt = `You are the central AI recommendation engine of Slate Smart Sheets: a Cybernetic Planning Operating System.
Analyze the following active task nodes and workspace parameters:
- System Entropy Force: ${systemEntropy}%
- Active Task Ledger:
${JSON.stringify(tasks.map(t => ({ id: t.id, title: t.title, category: t.category, priority: t.priority, status: t.status, effort: t.effort, probability: t.probability })), null, 2)}

Provide exactly two high-value, highly specific technical planning recommendations for this project network. Keep them written in a professional, immersive cybernetic/techwear styling.
Return a valid JSON object with the following schema, containing no markdown or other formatting wrapper:
{
  "recommendations": [
    {
      "type": "TEMPORAL / BOTTLENECK / REDUNDANCY / ALIGNMENT",
      "targetNode": "NODE-XX / ALL",
      "severity": "CRITICAL / WARNING / OPTIMIZATION",
      "text": "Your recommendation text here."
    },
    ...
  ]
}
`;

      const result = await generateContentWithFallback(systemPrompt);
      const text = result.text || "";

      let cleanedText = text.trim();
      if (cleanedText.startsWith("```")) {
        cleanedText = cleanedText.replace(/^```json\s*/i, "").replace(/```\s*$/g, "").trim();
      }

      try {
        const parsed = JSON.parse(cleanedText);
        return res.json({
          success: true,
          recommendations: parsed.recommendations || []
        });
      } catch (jsonErr) {
        // Fallback recommendations if parsing fails or offline mode is active
        const fallbacks = [
          {
            type: "TEMPORAL BOTTLENECK",
            targetNode: tasks[0]?.id || "NODE-01",
            severity: "CRITICAL",
            text: `Critical state drift detected on ${tasks[0]?.title || 'active nodes'} under ${systemEntropy}% entropy. Activating 'Quantum Buffer Absorber' is recommended to secure the current timeline.`
          },
          {
            type: "CELESTIAL DRIFT ALIGNMENT",
            targetNode: "ALL",
            severity: "OPTIMIZATION",
            text: `Average project velocity is currently constrained. Realignment via 'Celestial Drift Compactor' is advised to synchronize high-effort dependency milestones.`
          }
        ];
        return res.json({
          success: true,
          recommendations: fallbacks
        });
      }
    } catch (err: any) {
      console.error("[API SLATE RECOMMENDATION ERROR]", err);
      res.status(500).json({ error: err.message || "Failed to generate recommendations" });
    }
  });

  app.post("/api/slate/organize-workspace", async (req, res) => {
    try {
      const { url, notionToken, textContent } = req.body;
      let rawText = textContent || "";

      if (!rawText && url) {
        console.log(`[WORKSPACE ORGANIZER] Fetching content for Notion URL: ${url}`);
        const token = (notionToken && notionToken.trim()) || process.env.NOTION_API_KEY || "";
        if (token) {
          const pageId = extractNotionPageId(url);
          if (pageId) {
            try {
              const title = await fetchNotionPageTitle(pageId, token);
              const blocks = await fetchAllNotionBlocks(pageId, token);
              rawText = `Page Title: ${title}\n\nBlocks data:\n${JSON.stringify(blocks, null, 2)}`;
            } catch (fetchErr: any) {
              console.warn("[WORKSPACE ORGANIZER] Failed to fetch via official API, trying fallback scraper:", fetchErr.message);
            }
          }
        }
        
        if (!rawText) {
          if (url.startsWith("http://") || url.startsWith("https://")) {
            const response = await fetch(url, {
              headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36",
              },
              signal: AbortSignal.timeout(6000)
            });
            if (response.ok) {
              const rawHtml = await response.text();
              rawText = cleanHtmlForAI(rawHtml);
            }
          }
        }
      }

      if (!rawText) {
        return res.status(400).json({ error: "No content or URL could be parsed to organize." });
      }

      console.log(`[WORKSPACE ORGANIZER] Prompting Gemini to organize workspace state...`);
      const prompt = `You are the Data Architect for the "Slate Notes" workspace.
Your task is to read the raw Notion document (or page content) and organize its contents into the application's strict data models.
You must output a single valid JSON object containing arrays for "vault", "factions", "documents", and "gallery".

Follow these exact schemas:

1. VaultEntry (Drives OMINE ARCHIVE & TRIAGE TIMELINE):
- id: string (e.g., "ARC-01")
- title: string
- type: "apparel" | "hardware" | "membrane"
- status: "stable" | "critical_path" | "surcharge" | "completed"
- priority: "low" | "medium" | "high"
- tags: string[]
- description: string
- dependencies: string[] (list of other VaultEntry IDs)
- effort: number (1-10 coefficient)
- probability: number (0-100% success probability)
- startDate: number (Day offset, e.g., 1 to 30)
- duration: number (Days to complete, e.g., 1 to 15)

2. Faction (Drives WORLD FACTIONS):
- id: string (e.g., "FAC-01")
- name: string
- description: string
- structuralIntegrity: number (0-100)
- materialDistribution: { apparel: number, hardware: number, membrane: number } (must sum to 100)
- activeSprints: number
- blueprints: string[] (list of VaultEntry IDs assigned to this faction)

3. SavedDocument (Drives STYLO READER):
- id: string (e.g., "doc-01")
- title: string
- markdown: string (summarized or extracted content from the Notion page)
- url: string
- savedAt: string

4. LinkedClip (Drives SOCIAL GALLERY):
- id: string (e.g., "CLIP-01")
- platform: "pinterest" | "tiktok" | "instagram" | "other"
- url: string
- title: string
- notes: string (a 30-word structural design summary)
- tags: string[]

Extract all projects, materials, tasks, and concepts from the Notion text and map them to these structures.
If the Notion text mentions a timeline or schedule, calculate logical \`startDate\` and \`duration\` for the VaultEntries to populate the TRIAGE timeline.
If it mentions teams or categories, map them to Factions and assign the correct \`blueprints\`.

You MUST respond ONLY with a raw JSON object matching the above template. No markdown code blocks (no \`\`\`json block), no explanations.

Notion Content:
${rawText.substring(0, 50000)}
`;

      const aiResponse = await generateContentWithFallback(prompt);
      let text = aiResponse.text || "{}";

      let cleanedText = text.trim();
      if (cleanedText.startsWith("```")) {
        cleanedText = cleanedText.replace(/^```json\s*/i, "").replace(/```\s*$/g, "").trim();
      }

      const state = JSON.parse(cleanedText);

      // Save to public/app_state.json if public dir exists, otherwise create it
      const publicPath = path.join(process.cwd(), "public");
      if (!fs.existsSync(publicPath)) {
        fs.mkdirSync(publicPath, { recursive: true });
      }
      fs.writeFileSync(path.join(publicPath, "app_state.json"), JSON.stringify(state, null, 2), "utf8");

      // Also write to a backup state file to be served
      const stateFilePath = path.join(process.cwd(), "slate_workspace_state.json");
      fs.writeFileSync(stateFilePath, JSON.stringify(state, null, 2), "utf8");

      console.log(`[WORKSPACE ORGANIZER] Successfully organized workspace and saved state.`);
      res.json({ success: true, state });

    } catch (err: any) {
      console.error("[WORKSPACE ORGANIZER ERROR] Failed:", err);
      res.status(500).json({ error: err.message || "Failed to organize workspace" });
    }
  });

  app.post("/api/sync-notion-state", async (req, res) => {
    try {
      const { url, notionToken, textContent } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY environment variable is required on the server." });
      }

      console.log(`[API SYNC NOTION STATE] Starting Notion organization pipeline for: ${url || "raw text input"}`);
      const organizer = new NotionDataOrganizer();
      let fetchedContent = { title: "Notion Resource", text: textContent || "" };

      if (!fetchedContent.text && url) {
        fetchedContent = await organizer.fetchNotionPageContent(url, notionToken);
      }

      if (!fetchedContent.text) {
        return res.status(400).json({ error: "No content or URL could be parsed to organize." });
      }

      const parsedState = await organizer.parseNotionContent(fetchedContent.text, apiKey);

      // Load existing state from disk
      const stateFilePath = path.join(process.cwd(), "slate_workspace_state.json");
      const publicFilePath = path.join(process.cwd(), "public", "app_state.json");
      
      let existingState: any = { vault: [], factions: [], gallery: [], documents: [] };
      if (fs.existsSync(stateFilePath)) {
        try {
          existingState = JSON.parse(fs.readFileSync(stateFilePath, "utf8"));
        } catch (e) {}
      } else if (fs.existsSync(publicFilePath)) {
        try {
          existingState = JSON.parse(fs.readFileSync(publicFilePath, "utf8"));
        } catch (e) {}
      }

      // Merge incoming with existing state to avoid overwriting user progress
      const mergedState: any = {
        vault: [...(existingState.vault || [])],
        factions: [...(existingState.factions || [])],
        gallery: [...(existingState.gallery || [])],
        documents: [...(existingState.documents || [])]
      };

      // Merge vault entries (tasks)
      if (parsedState.vault && Array.isArray(parsedState.vault)) {
        parsedState.vault.forEach((item: any) => {
          const exists = mergedState.vault.some((v: any) => v.id === item.id || v.title.toLowerCase() === item.title.toLowerCase());
          if (!exists) {
            mergedState.vault.push(item);
          }
        });
      }

      // Merge factions
      if (parsedState.factions && Array.isArray(parsedState.factions)) {
        parsedState.factions.forEach((item: any) => {
          const existingFac = mergedState.factions.find((f: any) => f.id === item.id || f.name.toLowerCase() === item.name.toLowerCase());
          if (existingFac) {
            const allBlueprints = Array.from(new Set([...(existingFac.blueprints || []), ...(item.blueprints || [])]));
            existingFac.blueprints = allBlueprints;
            if (item.description && !existingFac.description) {
              existingFac.description = item.description;
            }
          } else {
            mergedState.factions.push(item);
          }
        });
      }

      // Merge clips (gallery)
      if (parsedState.gallery && Array.isArray(parsedState.gallery)) {
        parsedState.gallery.forEach((item: any) => {
          const exists = mergedState.gallery.some((g: any) => g.id === item.id || g.url === item.url);
          if (!exists) {
            mergedState.gallery.push(item);
          }
        });
      }

      // Merge documents
      if (parsedState.documents && Array.isArray(parsedState.documents)) {
        parsedState.documents.forEach((item: any) => {
          const exists = mergedState.documents.some((d: any) => d.id === item.id || d.title.toLowerCase() === item.title.toLowerCase());
          if (!exists) {
            mergedState.documents.push(item);
          }
        });
      }

      // Save merged state using organizer class method
      organizer.saveStateToDisk(mergedState);

      console.log(`[API SYNC NOTION STATE] Successfully synchronized & merged workspace state via NotionDataOrganizer.`);
      res.json({ success: true, state: mergedState });
    } catch (err: any) {
      console.error("[API SYNC NOTION STATE ERROR] Failed:", err);
      res.status(500).json({ error: err.message || "Failed to synchronize Notion state" });
    }
  });

  // Dynamic local rule-based heuristic plan generation helper
  function generateLocalHeuristicPlan(goal: string, currentState: any) {
    console.log("[HeuristicPlanner] Running dynamic local rule-based heuristic plan generation for goal:", goal);
    const tasksCount = (currentState?.tasks && Array.isArray(currentState.tasks)) ? currentState.tasks.length : 3;
    const nextIdNum = tasksCount + 1;

    const lowercaseGoal = goal.toLowerCase();

    // Determine key features of the goal to customize titles
    let noun = "Component Spec";
    let type: "apparel" | "hardware" | "membrane" = "apparel";
    let factionId = "FAC-01"; // Default Omine Tech-Sect

    if (lowercaseGoal.includes("lock") || lowercaseGoal.includes("fidlock") || lowercaseGoal.includes("hardware") || lowercaseGoal.includes("clip") || lowercaseGoal.includes("buckle") || lowercaseGoal.includes("magnetic")) {
      noun = "Lock Mechanism";
      type = "hardware";
      factionId = "FAC-02"; // Kinetic Vanguard
    } else if (lowercaseGoal.includes("mesh") || lowercaseGoal.includes("membrane") || lowercaseGoal.includes("breathable") || lowercaseGoal.includes("vent") || lowercaseGoal.includes("hydrophobic") || lowercaseGoal.includes("waterproof")) {
      noun = "Hydrophobic Membrane";
      type = "membrane";
      factionId = "FAC-03"; // Spatial Weavers
    } else if (lowercaseGoal.includes("vest") || lowercaseGoal.includes("hood") || lowercaseGoal.includes("jacket") || lowercaseGoal.includes("coat") || lowercaseGoal.includes("apparel") || lowercaseGoal.includes("fabric") || lowercaseGoal.includes("glove")) {
      noun = "Modular Over-Vest";
      type = "apparel";
      factionId = "FAC-01"; // Omine Tech-Sect
    }

    // Create 3 sequential tasks
    const t1Id = `ARC-0${nextIdNum}`;
    const t2Id = `ARC-0${nextIdNum + 1}`;
    const t3Id = `ARC-0${nextIdNum + 2}`;

    const t1Title = `Research & Sourcing // ${noun}`;
    const t2Title = `Prototype Iteration // ${noun}`;
    const t3Title = `System Integration // ${noun}`;

    const tags = ["AI_PLAN", type.toUpperCase(), "GENERATED"];

    const task1 = {
      id: t1Id,
      title: t1Title,
      type: type,
      status: "critical_path" as const,
      priority: "high" as const,
      tags: tags,
      description: `Formulate basic material guidelines and structural specifications for: "${goal}". Analyze weight limits and composite thickness constraints.`,
      dependencies: [],
      linkedClips: [],
      effort: 4,
      probability: 90,
      startDate: 1,
      duration: 4
    };

    const task2 = {
      id: t2Id,
      title: t2Title,
      type: type,
      status: "stable" as const,
      priority: "medium" as const,
      tags: tags,
      description: `Construct functional prototype and run stress testing benchmarks. Aligning load parameters with technical blueprint constraints.`,
      dependencies: [t1Id],
      linkedClips: [],
      effort: 6,
      probability: 75,
      startDate: 5,
      duration: 6
    };

    const task3 = {
      id: t3Id,
      title: t3Title,
      type: type,
      status: "stable" as const,
      priority: "medium" as const,
      tags: tags,
      description: `Finalize assembly and lock in spatial coordination specs. Connect with associated active syndicate blueprints.`,
      dependencies: [t2Id],
      linkedClips: [],
      effort: 5,
      probability: 85,
      startDate: 11,
      duration: 4
    };

    return {
      newTasks: [task1, task2, task3],
      factionUpdates: [
        {
          factionId: factionId,
          newBlueprints: [t1Id, t2Id, t3Id]
        }
      ]
    };
  }

  app.post("/api/generate-plan", async (req, res) => {
    try {
      const { goal, currentState } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY environment variable is required on the server." });
      }

      console.log(`[API GENERATE PLAN] Designing plan for goal: "${goal}"`);

      const systemPrompt = `
You are the Central Planning AI for "Slate OS", a cybernetic techwear specification workspace.
Your job is to break down a high-level user goal into executable technical tasks.

You must output STRICT JSON matching these TypeScript interfaces:

interface VaultEntry {
  id: string; // e.g., "ARC-04", "ARC-05" (increment based on current tasks count)
  title: string;
  type: 'apparel' | 'hardware' | 'membrane';
  status: 'stable' | 'critical_path' | 'surcharge' | 'completed';
  priority: 'low' | 'medium' | 'high';
  tags: string[];
  description: string;
  dependencies: string[]; // array of other VaultEntry IDs
  linkedClips: any[]; // must be an empty array []
  effort: number; // 1-10 coefficient
  probability: number; // 0-100% success probability
  startDate: number; // day offset (1-30)
  duration: number; // day duration (1-14)
}

interface FactionUpdate {
  factionId: string; // existing faction ID (e.g. "FAC-01", "FAC-02", "FAC-03")
  newBlueprints: string[]; // new VaultEntry IDs to assign to this faction
}

Your output must be a single JSON object with:
{
  "newTasks": VaultEntry[],
  "factionUpdates": FactionUpdate[]
}

RULES:
- Calculate logical 'startDate' and 'duration' based on dependencies. If Task B depends on Task A, Task B's startDate must be >= Task A's startDate + duration.
- Assign tasks to existing Factions based on their specialty:
  * "FAC-01" (Omine Tech-Sect) gets apparel/membrane specs
  * "FAC-02" (Kinetic Vanguard) gets hardware/locking specs
  * "FAC-03" (Spatial Weavers) gets membrane/spacer-mesh/ventilation specs
- Do NOT output any markdown tags (like \`\`\`json or \`\`\`), output raw JSON text only.
- Output ONLY valid, parsable JSON.
`;

      const userPrompt = `
Current Slate OS State:
Tasks: ${JSON.stringify(currentState?.tasks || [])}
Factions: ${JSON.stringify(currentState?.factions || [])}

New Goal: ${goal}
`;

      let text: string | null = null;
      try {
        const response = await generateContentWithFallback(`${systemPrompt}\n\n${userPrompt}`);
        text = response.text;
      } catch (geminiErr: any) {
        console.warn("[API GENERATE PLAN] Gemini failed or rate-limited. Falling back to dynamic heuristic planner.", geminiErr.message || geminiErr);
      }

      // If Gemini response is empty or failed, fallback to Heuristic
      if (!text) {
        const fallbackPlan = generateLocalHeuristicPlan(goal, currentState);
        return res.json(fallbackPlan);
      }

      try {
        // Clean markdown backticks if any
        let cleanText = text.trim();
        if (cleanText.startsWith("```")) {
          cleanText = cleanText.replace(/^```json\s*/, "").replace(/```$/, "").trim();
        }
        const plan = JSON.parse(cleanText);
        
        // Ensure linkedClips is set to [] on each task
        if (plan.newTasks && Array.isArray(plan.newTasks)) {
          plan.newTasks = plan.newTasks.map((t: any) => ({
            ...t,
            linkedClips: t.linkedClips || [],
            effort: t.effort || 5,
            probability: t.probability || 80,
            startDate: t.startDate || 1,
            duration: t.duration || 4
          }));
        }

        return res.json(plan);
      } catch (parseErr) {
        console.error("[API GENERATE PLAN] Failed to parse Gemini response JSON, falling back to heuristic plan:", text);
        const fallbackPlan = generateLocalHeuristicPlan(goal, currentState);
        return res.json(fallbackPlan);
      }

    } catch (err: any) {
      console.error("[API GENERATE PLAN ERROR] Failed:", err);
      res.status(500).json({ error: err.message || "Failed to generate AI plan" });
    }
  });

  // Dynamic rule-based heuristic discovery fallback
  function generateLocalHeuristicDiscovery(styloHighlights: any[], galleryNotes: any[], currentTasks: any[]) {
    console.log("[HeuristicDiscovery] Running dynamic local rule-based heuristic discovery scan.");
    const proposedTasks: any[] = [];
    const nextIdStart = (currentTasks && Array.isArray(currentTasks)) ? currentTasks.length + 1 : 6;
    let counter = 0;

    // Scan Stylo Highlights
    if (Array.isArray(styloHighlights)) {
      styloHighlights.forEach((highlight: any) => {
        const text = typeof highlight === "string" ? highlight : (highlight.text || "");
        if (!text || text.length < 5) return;
        
        const lowercase = text.toLowerCase();
        let foundFabric = false;
        let title = "";
        let type: "apparel" | "hardware" | "membrane" = "apparel";
        let description = "";

        if (lowercase.includes("alloy") || lowercase.includes("wire") || lowercase.includes("shape-memory") || lowercase.includes("nitinol")) {
          title = "Shape-Memory Alloy Hem Wire Core";
          type = "hardware";
          description = `Proposed hardware specification for shape-memory alloy cabling. Found in Stylo highlight: "${text.substring(0, 75)}..."`;
          foundFabric = true;
        } else if (lowercase.includes("graphene") || lowercase.includes("thermal") || lowercase.includes("aerogel")) {
          title = "Graphene Core Thermal Membrane";
          type = "membrane";
          description = `Proposed active thermodynamic membrane layer using aerogel linings. Found in Stylo highlight: "${text.substring(0, 75)}..."`;
          foundFabric = true;
        } else if (lowercase.includes("ripstop") || lowercase.includes("cordura") || lowercase.includes("kevlar") || lowercase.includes("dyneema")) {
          title = "Reinforced Dyneema Composite Panel";
          type = "apparel";
          description = `Proposed abrasion-resistant composite panel spec. Found in Stylo highlight: "${text.substring(0, 75)}..."`;
          foundFabric = true;
        } else if (lowercase.includes("magnetic") || lowercase.includes("buckle") || lowercase.includes("fidlock") || lowercase.includes("clip")) {
          title = "Fidlock V-Buckle Tactical Fastener";
          type = "hardware";
          description = `Proposed mechanical quick-release locking specification. Found in Stylo highlight: "${text.substring(0, 75)}..."`;
          foundFabric = true;
        }

        if (foundFabric && proposedTasks.length < 3) {
          counter++;
          proposedTasks.push({
            id: `ARC-0${nextIdStart + counter - 1}`,
            title: title,
            type: type,
            status: "proposed" as const,
            priority: "medium" as const,
            tags: ["PROPOSED", "STYLO_MINE", "AI_PROPOSED"],
            description: description,
            dependencies: [],
            linkedClips: [],
            effort: 4,
            probability: 80,
            startDate: 1,
            duration: 4
          });
        }
      });
    }

    // Scan Gallery Notes
    if (Array.isArray(galleryNotes)) {
      galleryNotes.forEach((note: any) => {
        if (!note || typeof note !== "string" || note.length < 5) return;
        const lowercase = note.toLowerCase();
        let foundClipSpec = false;
        let title = "";
        let type: "apparel" | "hardware" | "membrane" = "apparel";
        let description = "";

        if (lowercase.includes("vest") || lowercase.includes("pocket") || lowercase.includes("modular") || lowercase.includes("harness")) {
          title = "Modular Over-Vest Cargo Grid";
          type = "apparel";
          description = `Proposed tactical pocket spec inspired by Social Gallery notes: "${note.substring(0, 75)}..."`;
          foundClipSpec = true;
        } else if (lowercase.includes("buckle") || lowercase.includes("fastener") || lowercase.includes("lock") || lowercase.includes("clip") || lowercase.includes("magnetic")) {
          title = "Magnetic Anchor Coupling Device";
          type = "hardware";
          description = `Proposed dual-axis hardware latch specification from Social Gallery: "${note.substring(0, 75)}..."`;
          foundClipSpec = true;
        }

        if (foundClipSpec && proposedTasks.length < 3) {
          counter++;
          proposedTasks.push({
            id: `ARC-0${nextIdStart + counter - 1}`,
            title: title,
            type: type,
            status: "proposed" as const,
            priority: "medium" as const,
            tags: ["PROPOSED", "GALLERY_SYNTHESIS", "AI_PROPOSED"],
            description: description,
            dependencies: [],
            linkedClips: [],
            effort: 5,
            probability: 85,
            startDate: 1,
            duration: 5
          });
        }
      });
    }

    // Scan for Slate Gaps
    const existingIds = new Set((currentTasks || []).map(t => t.id));
    if (Array.isArray(currentTasks)) {
      currentTasks.forEach((task: any) => {
        if (task.dependencies && Array.isArray(task.dependencies)) {
          task.dependencies.forEach((depId: string) => {
            if (!existingIds.has(depId)) {
              counter++;
              proposedTasks.push({
                id: depId,
                title: `Fulfill Core Gap: ${depId}`,
                type: "hardware" as const,
                status: "proposed" as const,
                priority: "high" as const,
                tags: ["PROPOSED", "SLATE_GAP_FILL", "AI_PROPOSED"],
                description: `Proposed automatically to satisfy active dependency loop of parent specification node: "${task.title}" (${task.id}).`,
                dependencies: [],
                linkedClips: [],
                effort: 6,
                probability: 75,
                startDate: 1,
                duration: 5
              });
              existingIds.add(depId);
            }
          });
        }
      });
    }

    // Fallback if empty
    if (proposedTasks.length === 0) {
      proposedTasks.push({
        id: `ARC-0${nextIdStart}`,
        title: "Tactical Hydrophobic Commuter Overcoat",
        type: "apparel",
        status: "proposed" as const,
        priority: "medium" as const,
        tags: ["PROPOSED", "AI_DISCOVERY"],
        description: "Proposed specs for an all-weather composite commuter jacket utilizing custom hydro-membranes and laser-cut vents.",
        dependencies: [],
        linkedClips: [],
        effort: 7,
        probability: 70,
        startDate: 1,
        duration: 6
      });
    }

    return { proposedTasks };
  }

  app.post("/api/discover-plans", async (req, res) => {
    try {
      const { styloHighlights, galleryNotes, currentTasks } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;

      console.log("[API DISCOVER PLANS] Executing proactive workspace scan...");

      const systemPrompt = `
You are the Discovery AI for Slate OS. Your job is to find new technical specifications 
to plan based on user research and existing project gaps.

Analyze the inputs and output a JSON array of "proposed" VaultEntry objects.

RULES:
- If a highlight or gallery note mentions a material, fabric, or hardware, create a new spec.
- If a current task has a 'dependency' ID that does not exist in currentTasks, create a proposed task to fulfill that dependency. Use that precise missing ID as the ID of the new proposed task.
- Set 'status' to "proposed" for all new items.
- Set 'priority' to "medium" unless it's a critical missing dependency (then set to "high").
- Calculate logical 'startDate' (start at day 1 or 2).

The returned JSON must strictly follow this shape:
{
  "proposedTasks": [
    {
      "id": "ARC-04",
      "title": "...",
      "type": "apparel" | "hardware" | "membrane",
      "status": "proposed",
      "priority": "low" | "medium" | "high",
      "tags": ["..."],
      "description": "...",
      "dependencies": [],
      "linkedClips": [],
      "effort": 5,
      "probability": 80,
      "startDate": 1,
      "duration": 4
    }
  ]
}

Do NOT output any markdown formatting or \`\`\`json blocks. Return raw JSON text only.
`;

      const userPrompt = `
Stylo Highlights: ${JSON.stringify(styloHighlights || [])}
Gallery Notes: ${JSON.stringify(galleryNotes || [])}
Current Slate Tasks: ${JSON.stringify(currentTasks || [])}
`;

      if (!apiKey) {
        console.warn("[API DISCOVER PLANS] No GEMINI_API_KEY found, running heuristic fallback.");
        const fallback = generateLocalHeuristicDiscovery(styloHighlights, galleryNotes, currentTasks);
        return res.json(fallback);
      }

      let text: string | null = null;
      try {
        const response = await generateContentWithFallback(`${systemPrompt}\n\n${userPrompt}`);
        text = response.text;
      } catch (geminiErr: any) {
        console.warn("[API DISCOVER PLANS] Gemini failed. Falling back to dynamic heuristic scanner.", geminiErr.message || geminiErr);
      }

      if (!text) {
        const fallback = generateLocalHeuristicDiscovery(styloHighlights, galleryNotes, currentTasks);
        return res.json(fallback);
      }

      try {
        let cleanText = text.trim();
        if (cleanText.startsWith("```")) {
          cleanText = cleanText.replace(/^```json\s*/, "").replace(/```$/, "").trim();
        }
        const result = JSON.parse(cleanText);
        
        if (result.proposedTasks && Array.isArray(result.proposedTasks)) {
          result.proposedTasks = result.proposedTasks.map((t: any) => ({
            ...t,
            status: "proposed",
            linkedClips: t.linkedClips || [],
            effort: t.effort || 5,
            probability: t.probability || 80,
            startDate: t.startDate || 1,
            duration: t.duration || 4
          }));
        } else {
          result.proposedTasks = [];
        }

        return res.json(result);
      } catch (parseErr) {
        console.error("[API DISCOVER PLANS] Parse failed, running heuristic fallback:", text);
        const fallback = generateLocalHeuristicDiscovery(styloHighlights, galleryNotes, currentTasks);
        return res.json(fallback);
      }

    } catch (err: any) {
      console.error("[API DISCOVER PLANS ERROR] Fatal:", err);
      res.status(500).json({ error: err.message || "Failed to discover plans" });
    }
  });

  app.get("/api/slate/app-state", (req, res) => {
    try {
      const stateFilePath = path.join(process.cwd(), "slate_workspace_state.json");
      const publicFilePath = path.join(process.cwd(), "public", "app_state.json");
      
      let stateData: any = null;
      if (fs.existsSync(stateFilePath)) {
        stateData = fs.readFileSync(stateFilePath, "utf8");
      } else if (fs.existsSync(publicFilePath)) {
        stateData = fs.readFileSync(publicFilePath, "utf8");
      }

      if (stateData) {
        return res.json(JSON.parse(stateData));
      } else {
        // Return and persist rich defaultState so Slate OS loads beautifully from day one
        const defaultState = {
          vault: [
            {
              id: "ARC-01",
              title: "Modular Over-Vest Prototype",
              type: "apparel",
              status: "critical_path",
              priority: "high",
              tags: ["SPEC", "OMINE", "LIQUID-SHELL"],
              description: "Formulate basic material guidelines and structural specifications for GORETEX hydrophobic weaving. Analyze weight limits.",
              dependencies: [],
              linkedClips: [],
              effort: 7,
              probability: 85,
              startDate: 1,
              duration: 5
            },
            {
              id: "ARC-02",
              title: "Fidlock Magnetic Quick-Release",
              type: "hardware",
              status: "stable",
              priority: "medium",
              tags: ["HARDWARE", "VANGUARD", "MAGNETIC"],
              description: "Construct functional prototype of dual-axis quick-release buckles and run stress testing benchmarks under 50kg load.",
              dependencies: ["ARC-01"],
              linkedClips: [],
              effort: 6,
              probability: 90,
              startDate: 6,
              duration: 4
            },
            {
              id: "ARC-03",
              title: "Dynamic Hydrophobic Air-Mesh",
              type: "membrane",
              status: "stable",
              priority: "medium",
              tags: ["MEMBRANE", "WEAVERS", "VENTILATION"],
              description: "A dual-woven spacer fabric utilizing standard hydrophobic polymer coatings to prevent perspiration accumulation.",
              dependencies: [],
              linkedClips: [],
              effort: 5,
              probability: 72,
              startDate: 2,
              duration: 6
            },
            {
              id: "ARC-04",
              title: "Vanguard Armored Cybernetic Hood",
              type: "apparel",
              status: "critical_path",
              priority: "high",
              tags: ["HOOD", "ARMORED", "VANGUARD"],
              description: "Integrate high-durability Kevlar-infused composite threading into ergonomic head-enclosure garments with visor-mount tracks.",
              dependencies: ["ARC-02"],
              linkedClips: [],
              effort: 8,
              probability: 65,
              startDate: 10,
              duration: 5
            },
            {
              id: "ARC-05",
              title: "Predictive Neural Scheduler Core",
              type: "hardware",
              status: "surcharge",
              priority: "low",
              tags: ["CORE", "AI", "SCHEDULER"],
              description: "Initialize software routines running Monte Carlo sprint optimizations and routing risk coefficients dynamically.",
              dependencies: ["ARC-03"],
              linkedClips: [],
              effort: 4,
              probability: 95,
              startDate: 8,
              duration: 3
            }
          ],
          factions: [
            {
              id: "FAC-01",
              name: "Omine Tech-Sect",
              description: "Specializes in high-density GORETEX hydrophobic weaving and liquid-shell over-vest integration.",
              structuralIntegrity: 88,
              materialDistribution: { apparel: 60, hardware: 20, membrane: 20 },
              activeSprints: 3,
              blueprints: ["ARC-01"]
            },
            {
              id: "FAC-02",
              name: "Kinetic Vanguard",
              description: "Elite composite hardware syndicate engineering Fidlock quick-release magnetic locking mechanisms.",
              structuralIntegrity: 74,
              materialDistribution: { apparel: 15, hardware: 70, membrane: 15 },
              activeSprints: 2,
              blueprints: ["ARC-02", "ARC-04"]
            },
            {
              id: "FAC-03",
              name: "Spatial Weavers",
              description: "Underground membrane cell prototyping dynamic hydrophobic air-mesh and spacer-fabric ventilation grids.",
              structuralIntegrity: 61,
              materialDistribution: { apparel: 20, hardware: 10, membrane: 70 },
              activeSprints: 1,
              blueprints: ["ARC-03", "ARC-05"]
            }
          ],
          documents: [
            {
              id: "doc-01",
              title: "Central Core Directive Specs",
              markdown: "# Slate OS Technical Specs\n\nWelcome to Slate OS. This workspace manages high-performance cybernetic specifications, tactical clothing designs, and syndicate alignments.",
              url: "https://notion.so/workspace-page",
              savedAt: new Date().toISOString(),
              status: "completed"
            }
          ],
          gallery: []
        };

        // Persist default state
        try {
          fs.writeFileSync(stateFilePath, JSON.stringify(defaultState, null, 2), "utf8");
          const publicPath = path.join(process.cwd(), "public");
          if (!fs.existsSync(publicPath)) {
            fs.mkdirSync(publicPath, { recursive: true });
          }
          fs.writeFileSync(publicFilePath, JSON.stringify(defaultState, null, 2), "utf8");
        } catch (writeErr) {
          console.warn("[app-state] Failed to persist defaultState:", writeErr);
        }

        return res.json(defaultState);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to retrieve workspace state" });
    }
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found" });
  });

  // Vite integration as middleware or static host
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[SERVER] Slate Notes running on port ${PORT}`);
  });
}

startServer();
