/**
 * Real-time Multi-Channel Link Validation Engine
 */

export interface ValidationResult {
  isValid: boolean;
  platform: 'pinterest' | 'tiktok' | 'instagram' | 'other';
  error?: string;
}

export function validateSocialUrl(url: string): ValidationResult {
  if (!url) {
    return { isValid: false, platform: 'other', error: 'Empty URL destination.' };
  }

  const trimmed = url.trim();

  // Basic URL syntax validation
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { isValid: false, platform: 'other', error: 'Target must use standard HTTP/HTTPS protocols.' };
    }
  } catch (e) {
    return { isValid: false, platform: 'other', error: 'Malformed URL sequence.' };
  }

  // Regex-driven channel detection
  const pinterestPattern = /(pinterest\.com\/pin\/|pin\.it\/|pinterest\.com\/[a-zA-Z0-9_-]+\/pin\/)/i;
  const tiktokPattern = /(tiktok\.com\/@.+\/video\/|vt\.tiktok\.com\/|tiktok\.com\/t\/)/i;
  const instagramPattern = /(instagram\.com\/p\/|instagram\.com\/reel\/|instagram\.com\/tv\/|instagram\.com\/[a-zA-Z0-9._-]+\/(p|reel)\/)/i;

  if (pinterestPattern.test(trimmed)) {
    return { isValid: true, platform: 'pinterest' };
  }
  if (tiktokPattern.test(trimmed)) {
    return { isValid: true, platform: 'tiktok' };
  }
  if (instagramPattern.test(trimmed)) {
    return { isValid: true, platform: 'instagram' };
  }

  // Fallback to general URL support but indicate it's categorized as 'other'
  return { 
    isValid: true, 
    platform: 'other', 
    error: 'Unrecognized social channel. Ingestion fallback will utilize standard scrapers.' 
  };
}
