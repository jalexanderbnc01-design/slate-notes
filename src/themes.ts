/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ReadingTheme } from "./types";

export const READING_THEMES: ReadingTheme[] = [
  {
    id: "graphite-glass",
    name: "Graphite Glass",
    bg: "bg-[#18191B]",
    text: "text-[#F1F1F1]",
    accentText: "text-[#FF8C32]",
    accentBg: "bg-[#FF8C32] text-[#101112] border-[#FF8C32]",
    cardBg: "bg-[#1A1B1E] text-[#D6D6DB]",
    borderColor: "border-white/[0.07]",
    mutedText: "text-[#A0A0A0]",
    calloutBg: "bg-white/[0.025] border border-white/[0.07] border-l-2 border-l-[#FF8C32]",
    codeBg: "bg-[#141518]",
    shadow: "shadow-[0_18px_42px_rgba(0,0,0,0.4)]",
  },
  {
    id: "editorial-black",
    name: "Editorial Black",
    bg: "bg-[#0F0F0F]",
    text: "text-white",
    accentText: "text-black",
    accentBg: "bg-white text-black border-white",
    cardBg: "bg-white text-[#121212]",
    borderColor: "border-white/10",
    mutedText: "text-neutral-400",
    calloutBg: "bg-neutral-50 border-l-4 border-l-black",
    codeBg: "bg-neutral-100",
    shadow: "shadow-[0_25px_50px_-12px_rgba(0,0,0,0.65)]",
  },
  {
    id: "solarized-cream",
    name: "Solarized Cream",
    bg: "bg-[#221B15]",
    text: "text-[#F5EFE3]",
    accentText: "text-[#CB4B16]",
    accentBg: "bg-[#FDF6E3] text-[#073642] border-[#D3C6A2]",
    cardBg: "bg-[#FDF6E3] text-[#073642]",
    borderColor: "border-white/10",
    mutedText: "text-[#9D8F7B]",
    calloutBg: "bg-[#F5ECDF] border-l-4 border-l-[#CB4B16]",
    codeBg: "bg-[#FCF9F2]",
    shadow: "shadow-[0_25px_50px_-12px_rgba(0,0,0,0.55)]",
  },
  {
    id: "brutalist-blue",
    name: "Brutalist Blue",
    bg: "bg-[#020C1F]",
    text: "text-white",
    accentText: "text-[#0052FF]",
    accentBg: "bg-[#0052FF] text-white border-[#0052FF]",
    cardBg: "bg-white text-[#020C1F]",
    borderColor: "border-white/15",
    mutedText: "text-[#7B92B5]",
    calloutBg: "bg-[#F0F5FF] border-l-4 border-l-[#0052FF]",
    codeBg: "bg-[#F5F8FF]",
    shadow: "shadow-[0_25px_50px_-12px_rgba(0,14,38,0.55)]",
  },
  {
    id: "cosmic-dark",
    name: "Cosmic Dark",
    bg: "bg-[#07090F]",
    text: "text-white",
    accentText: "text-[#BF7AF0]",
    accentBg: "bg-[#1E112A] text-[#BF7AF0] border-[#3B1F54]",
    cardBg: "bg-[#111827] text-[#E6EDF5]",
    borderColor: "border-white/10",
    mutedText: "text-[#94A3B8]",
    calloutBg: "bg-[#13111C] border-l-4 border-l-[#BF7AF0]",
    codeBg: "bg-[#05070B]",
    shadow: "shadow-[0_20px_40px_rgba(0,0,0,0.5)]",
  }
];

export const STARTER_NOTION_DOCS = [
  {
    id: "welcome-guide",
    title: "🚀 Notion Re-skinner: The Perfect Reading Experience",
    url: "https://notion.so/welcome-guide",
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
    url: "https://notion.so/daily-mindfulness-journal",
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
