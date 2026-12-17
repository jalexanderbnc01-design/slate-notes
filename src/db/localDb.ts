import fs from "fs";
import path from "path";
import { SavedDocument, HighlightNote, ReadingStats } from "../types";

const DB_FILE_PATH = path.join(process.cwd(), "stylo_local.json");

// Starters matching themes.ts exactly
const STARTER_DOCS: SavedDocument[] = [
  {
    id: "welcome-guide",
    title: "🚀 Notion Re-skinner: The Perfect Reading Experience",
    url: "",
    savedAt: new Date().toISOString(),
    markdown: `# 🚀 Notion Re-skinner: The Perfect Reading Experience

Welcome to your ultimate long-form reader! Notion pages are fantastic for capturing and writing ideas, but standard layouts can sometimes be distracting or lack the typographic comfort required for focused, multi-hour reading sessions. 

This reader takes your Notion content and transforms it into a customized, deeply personalized canvas engineered specifically for the human eye.

---

## 🎯 High-Performance Typography Pairings

We have built specific typeface pairings that correspond to different mental states:
*   **Classic Editorial (Serif)**: Uses elegant serif typefaces designed for premium publications like *The New Yorker* or *Medium*. It lowers optical fatigue and guides your focus.
*   **Geometric Modern (Sans)**: Minimalist, clean geometric forms designed for fast scanning, tech-blogs, and summaries.
*   **Monospace Dev (Mono)**: Pitch-perfect alignment for reading technical sheets, lines of code, and structured logs.

---

## 🛠️ Reading Comfort Mechanics

Take control of your focus using the reading companion control board:
1.  **Zen Focus Mode (Highlighting)**: Hover over or scroll past any block—the screen will gently dim the surrounding layout, highlighting only the current section you are actively reading.
2.  **Smooth Auto-Scroll**: Sit back and read hands-free! Set your desired speed (Words Per Minute) and watch the page automatically glide upwards.
3.  **ToC Outline Sidebar**: Jump instantly between sections using our dynamic table of contents outline that synchronizes as you scroll.
4.  **AI Reading Companion**: Ask questions in real-time, translate sections, or request instant summaries using the AI assistant panel.

---

## 📦 Supported Notion Components & Syntax

> 💡 **Callout Blocks**: In Notion, callout boxes highlight core insights or warnings. In our re-skinner, they receive beautiful icons, custom background panels, and colored accent borders matching your theme.

### Interactive Task Checklists
- [x] Paste public Notion URL or raw copy-paste content
- [x] Configure custom background tone and typography settings
- [ ] Turn on Zen Focus mode and enjoy reading without clutter!
- [ ] Ask the AI Companion to summarize this document

### High-Contrast Code Rendering
Here is a sample JavaScript block displaying our themes' visual syntax highlighting:

\`\`\`javascript
// Enjoy reading code blocks with theme-adaptive syntax styling!
function startZenMode(reader) {
  const settings = reader.getSettings();
  if (settings.focusMode) {
    document.body.classList.add("zen-focused");
    console.log("🌸 Focus mode active. Clear space, clear mind.");
  }
}
\`\`\`

### Deep-Reading Quote Panels
> "The reading of all good books is like conversation with the finest minds of past centuries." 
> — *René Descartes*

---

## 🔮 How to Reskin Your Own Pages

It is extremely easy to read your own pages:
1.  **Public URL Publish**: In Notion, click **Share** -> **Publish to Web** and copy the public link. Paste it into the input box at the top and click "Re-skin Page".
2.  **Instant Paste**: If you prefer keeping your page private, simply select the text inside your Notion page, copy it, and select the "Paste Notion Page" tab in our import modal. We will reconstruct it with premium styles instantly!

Feel free to click on any item in the Table of Contents on the left, adjust themes, or type a query in the AI Assistant on the right!`
  },
  {
    id: "meditation-journal",
    title: "🌿 Daily Focus & Mindfulness Journal",
    url: "",
    savedAt: new Date().toISOString(),
    markdown: `# 🌿 Daily Focus & Mindfulness Journal

This document serves as an exercise in mindful journaling, structured to promote focus and clean mental space.

---

## 🧘 Morning Practice Routine

A quick daily routine is essential for maintaining a high-performance cognitive state throughout the day.

> 🍃 **Zen Tip**: Start with just 5 minutes of focused breathing before checking emails or notification hubs.

### ⏱️ Sequential Steps
1.  **Body Scan**: Sit upright, close your eyes, and perform a progressive muscle relaxation scan from your head to your toes.
2.  **Anchor Breath**: Focus your attention on the feeling of air entering and leaving your nostrils.
3.  **Gratitude Write**: List three specific things you are grateful for today.

---

## 📋 Weekly Focus Matrix

| Quadrant | Priority | Intentional Outcome | Completed |
| :--- | :--- | :--- | :--- |
| High Impact / Fast | 🟢 Highest | Finalize the applet core mechanics | YES |
| High Impact / Slow | 🟡 Medium | Design perfect visual typography schemes | YES |
| Low Impact / Fast | 🔵 Low | Update background canvas noise | YES |

---

## ✍️ Weekly Reflection Quote

> "Simplicity is the ultimate sophistication. When you remove everything that is unnecessary, what remains is pure, undistracted truth."`
  }
];

export interface BriefingCache {
  briefing: string;
  hash: string;
  model: string;
}

export interface LocalDbSchema {
  articles: SavedDocument[];
  highlights: HighlightNote[];
  stats: ReadingStats;
  briefingCache?: BriefingCache;
}

const DEFAULT_DB: LocalDbSchema = {
  articles: STARTER_DOCS,
  highlights: [],
  stats: {
    totalWordsRead: 0,
    focusSeconds: 0,
    streakDays: 0,
    lastReadDate: new Date().toISOString().split("T")[0]
  }
};

export class LocalDb {
  private static cache: LocalDbSchema | null = null;

  private static load(): LocalDbSchema {
    if (this.cache) return this.cache;

    try {
      if (fs.existsSync(DB_FILE_PATH)) {
        const raw = fs.readFileSync(DB_FILE_PATH, "utf8");
        this.cache = JSON.parse(raw);
        return this.cache!;
      }
    } catch (err) {
      console.error("[LOCAL DB] Error loading file, falling back to defaults:", err);
    }

    // Seed/write default DB
    this.cache = { ...DEFAULT_DB };
    this.save();
    return this.cache;
  }

  private static save() {
    if (!this.cache) return;
    try {
      fs.writeFileSync(DB_FILE_PATH, JSON.stringify(this.cache, null, 2), "utf8");
    } catch (err) {
      console.error("[LOCAL DB] Error writing to disk:", err);
    }
  }

  public static getArticles(): SavedDocument[] {
    const db = this.load();
    return db.articles || [];
  }

  public static getArticle(id: string): SavedDocument | null {
    const db = this.load();
    return db.articles.find(a => a.id === id) || null;
  }

  public static saveArticle(article: SavedDocument): SavedDocument {
    const db = this.load();
    const idx = db.articles.findIndex(a => a.id === article.id || (article.url && a.url === article.url));
    if (idx >= 0) {
      db.articles[idx] = { ...db.articles[idx], ...article };
    } else {
      db.articles.unshift(article);
    }
    this.save();
    return article;
  }

  public static deleteArticle(id: string): boolean {
    const db = this.load();
    const lenBefore = db.articles.length;
    db.articles = db.articles.filter(a => a.id !== id);
    db.highlights = db.highlights.filter(h => h.docId !== id);
    this.save();
    return db.articles.length < lenBefore;
  }

  public static getHighlights(docId?: string): HighlightNote[] {
    const db = this.load();
    if (docId) {
      return db.highlights.filter(h => h.docId === docId);
    }
    return db.highlights || [];
  }

  public static saveHighlight(highlight: HighlightNote): HighlightNote {
    const db = this.load();
    const idx = db.highlights.findIndex(h => h.id === highlight.id);
    if (idx >= 0) {
      db.highlights[idx] = highlight;
    } else {
      db.highlights.unshift(highlight);
    }
    this.save();
    return highlight;
  }

  public static deleteHighlight(id: string): boolean {
    const db = this.load();
    const lenBefore = db.highlights.length;
    db.highlights = db.highlights.filter(h => h.id !== id);
    this.save();
    return db.highlights.length < lenBefore;
  }

  public static getStats(): ReadingStats {
    const db = this.load();
    return db.stats || DEFAULT_DB.stats;
  }

  public static saveStats(stats: ReadingStats): ReadingStats {
    const db = this.load();
    db.stats = stats;
    this.save();
    return db.stats;
  }

  public static getBriefingCache(): BriefingCache | null {
    const db = this.load();
    return db.briefingCache || null;
  }

  public static saveBriefingCache(cache: BriefingCache): void {
    const db = this.load();
    db.briefingCache = cache;
    this.save();
  }
}
