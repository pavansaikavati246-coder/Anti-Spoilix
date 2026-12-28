from datetime import date
from typing import Any, Dict, List
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.catalog import ContentCatalog, Episode, Season

DEFAULT_SEED_CATALOG: List[Dict[str, Any]] = [
    {
        "tmdb_id": 1396,
        "media_type": "tv",
        "title": "Breaking Bad",
        "overview": "A chemistry teacher diagnosed with cancer turns to manufacturing methamphetamine.",
        "release_date": date(2008, 1, 20),
        "total_seasons": 5,
        "total_episodes": 62,
        "genres": ["Drama", "Crime"],
        "keywords": ["walter white", "heisenberg", "jesse pinkman", "hank schrader", "gus fring"],
    },
    {
        "tmdb_id": 95396,
        "media_type": "tv",
        "title": "Severance",
        "overview": "Employees undergo a surgical procedure separating work memories from personal memories.",
        "release_date": date(2022, 2, 18),
        "total_seasons": 2,
        "total_episodes": 19,
        "genres": ["Drama", "Mystery", "Sci-Fi"],
        "keywords": ["lumon", "mark scout", "helly", "innie", "outie", "gemma", "ms. casey"],
    },
    {
        "tmdb_id": 66732,
        "media_type": "tv",
        "title": "Stranger Things",
        "overview": "A young boy vanishes in a small town uncovering secret experiments and supernatural forces.",
        "release_date": date(2016, 7, 15),
        "total_seasons": 5,
        "total_episodes": 42,
        "genres": ["Drama", "Mystery", "Sci-Fi"],
        "keywords": ["hawkins", "eleven", "upside down", "vecna", "hopper", "eddie munson"],
    },
    {
        "tmdb_id": 299534,
        "media_type": "movie",
        "title": "Avengers: Endgame",
        "overview": "The remaining Avengers assemble once more to reverse Thanos actions.",
        "release_date": date(2019, 4, 26),
        "total_seasons": 1,
        "total_episodes": 1,
        "genres": ["Action", "Adventure", "Sci-Fi"],
        "keywords": ["tony stark", "iron man", "thanos", "steve rogers", "natasha romanoff"],
    },
    {
        "tmdb_id": 1429,
        "media_type": "anime",
        "title": "Attack on Titan",
        "overview": "Humanity fights for survival behind giant walls against humanoid Titans.",
        "release_date": date(2013, 4, 7),
        "total_seasons": 4,
        "total_episodes": 89,
        "genres": ["Animation", "Action", "Drama"],
        "keywords": ["eren yeager", "mikasa", "levi", "titans", "marley", "rumbling"],
    },
    {
        "tmdb_id": 100088,
        "media_type": "tv",
        "title": "The Last of Us",
        "overview": "Joel and Ellie trek across a post-pandemic United States.",
        "release_date": date(2023, 1, 15),
        "total_seasons": 2,
        "total_episodes": 16,
        "genres": ["Drama", "Action", "Sci-Fi"],
        "keywords": ["joel", "ellie", "fireflies", "abby", "cordyceps"],
    },
]


async def ensure_seed_catalog(db: AsyncSession) -> None:
    existing = await db.scalar(select(ContentCatalog.id).limit(1))
    if existing is not None:
        return

    for item in DEFAULT_SEED_CATALOG:
        content = ContentCatalog(
            tmdb_id=item["tmdb_id"],
            media_type=item["media_type"],
            title=item["title"],
            original_title=item["title"],
            overview=item["overview"],
            release_date=item["release_date"],
            total_seasons=item["total_seasons"],
            total_episodes=item["total_episodes"],
            genres=item["genres"],
            keywords=item["keywords"],
            metadata_source="seed",
        )
        db.add(content)
        await db.flush()

        for s_num in range(1, min(item["total_seasons"], 5) + 1):
            ep_count = 1 if item["media_type"] == "movie" else 10
            season = Season(
                content_id=content.id,
                season_number=s_num,
                name=f"Season {s_num}",
                episode_count=ep_count,
            )
            db.add(season)
            await db.flush()
            for e_num in range(1, ep_count + 1):
                db.add(
                    Episode(
                        season_id=season.id,
                        episode_number=e_num,
                        title=f"Episode {e_num}",
                    )
                )
    await db.commit()
