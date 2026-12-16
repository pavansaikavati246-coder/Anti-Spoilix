import type { SiteAdapter } from "./adapter-interface";
import { ArticleAdapter } from "./article.adapter";
import { GenericAdapter } from "./generic.adapter";
import { InstagramAdapter } from "./instagram.adapter";
import { MessagingAdapter } from "./messaging.adapter";
import { MoviePortalAdapter } from "./movie-portal.adapter";
import { RedditAdapter } from "./reddit.adapter";
import { SocialAdapter } from "./social.adapter";
import { YouTubeAdapter } from "./youtube.adapter";

const ADAPTERS: SiteAdapter[] = [
  new InstagramAdapter(),
  new YouTubeAdapter(),
  new RedditAdapter(),
  new MessagingAdapter(),
  new SocialAdapter(),
  new ArticleAdapter(),
  new MoviePortalAdapter(),
  new GenericAdapter(),
];

export function resolveSiteAdapter(hostname: string): SiteAdapter {
  const cleanHost = hostname.toLowerCase();
  return ADAPTERS.find((adapter) => adapter.matches(cleanHost)) ?? new GenericAdapter();
}
