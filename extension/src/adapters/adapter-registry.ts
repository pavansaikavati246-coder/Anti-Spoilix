import type { SiteAdapter } from "./adapter-interface";
import { ArticleAdapter } from "./article.adapter";
import { GenericAdapter } from "./generic.adapter";
import { RedditAdapter } from "./reddit.adapter";
import { SocialAdapter } from "./social.adapter";
import { YouTubeAdapter } from "./youtube.adapter";

const ADAPTERS: SiteAdapter[] = [
  new YouTubeAdapter(),
  new RedditAdapter(),
  new SocialAdapter(),
  new ArticleAdapter(),
  new GenericAdapter(),
];

export function resolveSiteAdapter(hostname: string): SiteAdapter {
  return ADAPTERS.find((adapter) => adapter.matches(hostname.toLowerCase())) ?? new GenericAdapter();
}
