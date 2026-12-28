import type { SiteAdapter } from "./adapter-interface";
import { ArticleAdapter } from "./article.adapter";
import { DiscordAdapter } from "./discord.adapter";
import { FacebookAdapter } from "./facebook.adapter";
import { GenericAdapter } from "./generic.adapter";
import { InstagramAdapter } from "./instagram.adapter";
import { MoviePortalAdapter } from "./movie-portal.adapter";
import { RedditAdapter } from "./reddit.adapter";
import { SnapchatAdapter } from "./snapchat.adapter";
import { ThreadsAdapter } from "./threads.adapter";
import { TikTokAdapter } from "./tiktok.adapter";
import { WhatsAppAdapter } from "./whatsapp.adapter";
import { XAdapter } from "./x.adapter";
import { YouTubeAdapter } from "./youtube.adapter";

const ADAPTERS: SiteAdapter[] = [
  new YouTubeAdapter(),
  new InstagramAdapter(),
  new RedditAdapter(),
  new FacebookAdapter(),
  new XAdapter(),
  new ThreadsAdapter(),
  new TikTokAdapter(),
  new WhatsAppAdapter(),
  new SnapchatAdapter(),
  new DiscordAdapter(),
  new ArticleAdapter(),
  new MoviePortalAdapter(),
  new GenericAdapter(),
];

export function resolveSiteAdapter(hostname: string): SiteAdapter {
  const cleanHost = hostname.toLowerCase();
  return ADAPTERS.find((adapter) => adapter.matches(cleanHost)) ?? new GenericAdapter();
}
