import type {
  PlatformConfigState,
  PlatformSelectorRule,
  VersionedPlatformConfig,
} from "@anti-spoilix/shared";
import { getStorageLocal, setStorageLocal } from "./chrome-storage";

const PLATFORM_CONFIG_STATE_KEY = "anti_spoilix_platform_config_state";

const RAW_BUNDLED_PLATFORMS: Record<string, PlatformSelectorRule> = {
  youtube: {
    platformKey: "youtube",
    containerSelectors: [
      "ytd-rich-item-renderer",
      "ytd-rich-grid-media",
      "yt-lockup-view-model",
      "ytd-video-renderer",
      "ytd-grid-video-renderer",
      "ytd-playlist-video-renderer",
      "ytd-compact-video-renderer",
      "ytd-reel-item-renderer",
      "ytm-shorts-lockup-view-model",
      "ytm-shorts-lockup-view-model-v2",
      "ytd-reel-video-renderer",
      "#above-the-fold #title",
      "ytd-watch-metadata #description-inline-expander",
      "#description-inline-expander",
      "ytd-comment-thread-renderer",
      "ytd-comment-view-model",
    ],
    textSelectors: [
      "#video-title",
      "#video-title-link",
      "h3 a",
      ".yt-lockup-metadata-view-model-wiz__title",
      "yt-shorts-video-title-view-model",
      "yt-formatted-string#content-text",
      "#content-text",
      "#attributed-snippet-text",
      "h1",
    ],
    supportedContentTypes: [
      "Homepage thumbnails & previews",
      "Search results",
      "Shorts shelves & player",
      "Sidebar recommendations",
      "Watch title, description & comments",
    ],
    limitationNote:
      "Uses DOM extraction & metadata only; cross-origin CDN video streams are not frame-decoded without CORS.",
  },
  instagram: {
    platformKey: "instagram",
    containerSelectors: [
      "main article",
      "div[role='dialog'] article",
      "main a[href*='/reel/']",
      "main a[href*='/reels/']",
      "main a[href*='/p/']",
      "main section div[role='presentation']",
      "section[role='dialog'] > div",
      "ul._a9ym li",
      "ul ul li",
      "div[role='dialog'] ul li",
    ],
    textSelectors: [
      "h1",
      "h2",
      "span[dir='auto']",
      "div[dir='auto']",
      "figcaption",
      "a[href*='/explore/tags/']",
    ],
    supportedContentTypes: [
      "Feed posts",
      "Single-image & carousel posts",
      "Reels thumbnails & previews",
      "Explore grid & captions",
      "Accessible comments & Stories dialogs",
    ],
    limitationNote:
      "Cross-origin Meta CDN video buffers cannot be pixel-decoded in browser; relies on alt/caption/poster CV metadata.",
  },
  reddit: {
    platformKey: "reddit",
    containerSelectors: [
      "shreddit-post",
      "shreddit-comment",
      "div[data-testid='post-container']",
      "div.thing.link",
      "div[data-testid='comment']",
      "div.comment .entry",
    ],
    textSelectors: [
      "[slot='title']",
      "[slot='text-body']",
      "[slot='comment']",
      "h3",
      "a.title",
      "p",
      "img[alt]",
    ],
    supportedContentTypes: ["Feed posts", "Image/video previews", "Thumbnails", "Comments"],
  },
  facebook: {
    platformKey: "facebook",
    containerSelectors: [
      "div[role='article']",
      "div[data-ad-preview='message']",
      "div[data-pagelet*='FeedUnit']",
      "a[href*='/reel/']",
    ],
    textSelectors: ["[data-ad-preview='message']", "[dir='auto']", "img[alt]"],
    supportedContentTypes: ["Feed posts", "Image & video posts", "Reels links", "Captions"],
    limitationNote: "Some encrypted/obfuscated class graphs on Meta CDN rely on role/dir='auto' attributes.",
  },
  x: {
    platformKey: "x",
    containerSelectors: [
      "article[data-testid='tweet']",
      "div[data-testid='cellInnerDiv'] article",
    ],
    textSelectors: [
      "[data-testid='tweetText']",
      "[data-testid='card.wrapper']",
      "[data-testid='tweetPhoto'] img[alt]",
      "img[alt]",
    ],
    supportedContentTypes: ["Posts", "Images & GIFs", "Video previews", "Quoted cards"],
  },
  tiktok: {
    platformKey: "tiktok",
    containerSelectors: [
      "[data-e2e='recommend-list-item-container']",
      "[data-e2e='user-post-item']",
      "[data-e2e='search_top-item']",
      "[data-e2e='comment-level-1']",
      "[data-e2e='video-desc']",
    ],
    textSelectors: ["[data-e2e='video-desc']", "img[alt]", "a[title]"],
    supportedContentTypes: ["For You items", "Video covers", "Descriptions", "Top comments"],
    limitationNote: "Audio transcription and encrypted HLS frames are unavailable in DOM.",
  },
  threads: {
    platformKey: "threads",
    containerSelectors: ["div[data-pressable-container='true']", "main article"],
    textSelectors: ["span[dir='auto']", "div[dir='auto']", "img[alt]"],
    supportedContentTypes: ["Threads posts", "Images", "Video cards", "Captions"],
  },
  whatsapp_web: {
    platformKey: "whatsapp_web",
    containerSelectors: [
      "[data-testid='msg-container']",
      "div.copyable-text",
      "div[role='row'] [data-testid='media-state-manager']",
    ],
    textSelectors: ["span.selectable-text", "[data-testid='media-caption-input-container']"],
    supportedContentTypes: ["Messages (local-only default)", "Image captions", "Video previews"],
    limitationNote:
      "End-to-end encrypted messaging: text is evaluated strictly locally unless explicit cloud telemetry opt-in is enabled.",
  },
  discord_web: {
    platformKey: "discord_web",
    containerSelectors: [
      "li[id^='chat-messages-']",
      "div[id^='message-content-']",
      "article[class*='embed']",
    ],
    textSelectors: [
      "div[id^='message-content-']",
      "[class*='embedTitle']",
      "[class*='embedDescription']",
      "[class*='spoilerContent']",
      "img[alt]",
    ],
    supportedContentTypes: ["Channel messages (local-only default)", "Embeds", "Image attachments"],
    limitationNote: "Private channels default to local-only privacy-preserving evaluation.",
  },
  snapchat_web: {
    platformKey: "snapchat_web",
    containerSelectors: [
      "[data-testid='chat-message']",
      "div[role='listitem']",
      "a[href*='/spotlight/']",
      "div[class*='StoryCard']",
    ],
    textSelectors: ["span", "p", "img[alt]"],
    supportedContentTypes: ["Web chat items", "Spotlight tiles", "Story cards"],
    limitationNote: "Ephemeral snap blobs protected by WebRTC/canvas are restricted by Snapchat Web.",
  },
  wikipedia: {
    platformKey: "wikipedia",
    containerSelectors: [
      "#firstHeading",
      "table.infobox",
      ".mw-parser-output > p",
      ".mw-parser-output > ul > li",
      ".mw-parser-output > h2",
      ".mw-parser-output > h3",
    ],
    textSelectors: ["p", "li", "td", "th"],
    supportedContentTypes: ["Plot sections", "Infoboxes", "Cast & episode lists"],
  },
  movierulz: {
    platformKey: "movierulz",
    containerSelectors: [
      ".cont_display",
      ".boxed",
      ".movie-card",
      "[class*='movie-item']",
      "figure",
      "article",
      "main p",
      "main li",
    ],
    textSelectors: ["a[title]", "img[alt]", "h2", "h3", "p"],
    supportedContentTypes: ["Title listings", "Posters", "Synopsis blocks"],
    limitationNote: "Metadata-only browser DOM filtering; never scrapes or downloads media files.",
  },
  ibomma: {
    platformKey: "ibomma",
    containerSelectors: [
      ".article-item",
      ".movie-card",
      "[class*='poster-card']",
      "figure",
      "article",
      "main p",
      "main li",
    ],
    textSelectors: ["a[title]", "img[alt]", "h2", "h3", "p"],
    supportedContentTypes: ["Title listings", "Posters", "Synopsis blocks"],
    limitationNote: "Metadata-only browser DOM filtering; never scrapes or downloads media files.",
  },
  indian4movies: {
    platformKey: "indian4movies",
    containerSelectors: [
      ".movie-card",
      ".film-card",
      "[class*='movie-item']",
      "figure",
      "article",
      "main p",
      "main li",
    ],
    textSelectors: ["a[title]", "img[alt]", "h2", "h3", "p"],
    supportedContentTypes: ["Title listings", "Posters", "Synopsis blocks"],
    limitationNote: "Metadata-only browser DOM filtering; never scrapes or downloads media files.",
  },
  movieblast: {
    platformKey: "movieblast",
    containerSelectors: [
      ".movie-card",
      ".film-card",
      "[class*='poster-card']",
      "figure",
      "article",
      "main p",
      "main li",
    ],
    textSelectors: ["a[title]", "img[alt]", "h2", "h3", "p"],
    supportedContentTypes: ["Title listings", "Posters", "Synopsis blocks"],
    limitationNote: "Metadata-only browser DOM filtering; never scrapes or downloads media files.",
  },
};

export function computeConfigChecksum(
  version: string,
  platforms: Record<string, PlatformSelectorRule>
): string {
  const canonical = JSON.stringify({
    version,
    platforms: Object.keys(platforms)
      .sort()
      .map((k) => ({
        platformKey: k,
        containerSelectors: platforms[k].containerSelectors,
        textSelectors: platforms[k].textSelectors,
        supportedContentTypes: platforms[k].supportedContentTypes,
      })),
  });
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export const BUNDLED_DEFAULT_PLATFORM_CONFIG: VersionedPlatformConfig = {
  version: "2.1.0",
  publishedAt: "2026-12-28T00:00:00.000Z",
  checksum: computeConfigChecksum("2.1.0", RAW_BUNDLED_PLATFORMS),
  source: "bundled_default",
  platforms: RAW_BUNDLED_PLATFORMS,
};

let inMemoryPlatformConfig: VersionedPlatformConfig = BUNDLED_DEFAULT_PLATFORM_CONFIG;

export function getCachedPlatformConfigSync(): VersionedPlatformConfig {
  return inMemoryPlatformConfig;
}

export function getCachedPlatformRuleSync(platformKey: string): PlatformSelectorRule | null {
  return inMemoryPlatformConfig.platforms[platformKey] ?? null;
}

export async function loadPlatformConfigState(): Promise<PlatformConfigState> {
  const stored = await getStorageLocal<Partial<PlatformConfigState>>(
    PLATFORM_CONFIG_STATE_KEY,
    {}
  );
  const active =
    stored.activeConfig && stored.activeConfig.platforms
      ? stored.activeConfig
      : BUNDLED_DEFAULT_PLATFORM_CONFIG;
  inMemoryPlatformConfig = active;
  return {
    activeConfig: active,
    previousConfig: stored.previousConfig ?? null,
    lastUpdatedAt: stored.lastUpdatedAt ?? null,
    lastUpdateError: stored.lastUpdateError ?? null,
  };
}

export async function savePlatformConfigState(
  state: PlatformConfigState
): Promise<PlatformConfigState> {
  inMemoryPlatformConfig = state.activeConfig;
  await setStorageLocal(PLATFORM_CONFIG_STATE_KEY, state);
  return state;
}
