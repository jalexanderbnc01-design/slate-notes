/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ReadingTheme {
  id: string;
  name: string;
  bg: string;
  text: string;
  accentText: string;
  accentBg: string;
  cardBg: string;
  borderColor: string;
  mutedText: string;
  calloutBg: string;
  codeBg: string;
  shadow: string;
}

export interface TypographySettings {
  fontFamily: 'sans' | 'serif' | 'mono' | 'dyslexic';
  fontPairing: string; // descriptive pairing name
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  lineHeight: 'compact' | 'cozy' | 'spacious';
  maxWidth: 'narrow' | 'medium' | 'wide';
  align: 'left' | 'justify';
  density?: 'comfortable' | 'compact' | 'dense';
}

export interface HighlightNote {
  id: string;
  docId: string;
  text: string;
  note?: string;
  color: string; // hex or tailwind class for highlighters
  createdAt: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
}

export interface ReadingStats {
  totalWordsRead: number;
  focusSeconds: number;
  streakDays: number;
  lastReadDate?: string;
}

export interface SavedDocument {
  id: string;
  title: string;
  markdown: string;
  url?: string;
  savedAt: string;
  status?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface LinkedClip {
  id: string;
  platform: 'pinterest' | 'tiktok' | 'instagram' | 'other';
  url: string;
  title: string;
  addedAt: string;
  notes?: string; // a 30-word structural design summary
  tags?: string[]; // suggested tags
}

export interface VaultEntry {
  id: string;
  title: string;
  type: 'apparel' | 'hardware' | 'membrane';
  status: 'stable' | 'critical_path' | 'surcharge' | 'completed' | 'proposed';
  priority: 'low' | 'medium' | 'high';
  tags: string[];
  description: string;
  dependencies: string[]; // array of VaultEntry IDs
  linkedClips: LinkedClip[];
  effort?: number; // 1-10 coefficient
  probability?: number; // 0-100% success probability
  startDate?: number; // day offset (1-30)
  duration?: number; // day duration
}

export interface Faction {
  id: string;
  name: string;
  description: string;
  structuralIntegrity: number; // 0-100
  materialDistribution: { apparel: number; hardware: number; membrane: number };
  activeSprints: number;
  blueprints: string[]; // array of VaultEntry IDs
}

