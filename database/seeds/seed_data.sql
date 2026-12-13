-- ============================================================================
-- Anti-Spoilix Initial Catalog Seed Data (Fallback Metadata & Reference Titles)
-- ============================================================================
INSERT INTO content_catalog (id, tmdb_id, media_type, title, original_title, overview, release_date, total_seasons, total_episodes, genres, keywords, metadata_source)
VALUES
    ('11111111-1111-1111-1111-111111111101', 1396, 'tv', 'Breaking Bad', 'Breaking Bad', 'A chemistry teacher diagnosed with cancer turns to manufacturing methamphetamine.', '2008-01-20', 5, 62, '["Drama","Crime"]'::jsonb, '["walter white","heisenberg","jesse pinkman","hank schrader","gus fring"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111102', 95396, 'tv', 'Severance', 'Severance', 'Employees undergo a surgical procedure separating work memories from personal memories.', '2022-02-18', 2, 19, '["Drama","Mystery","Sci-Fi"]'::jsonb, '["lumon","mark scout","helly","innie","outie","gemma"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111103', 66732, 'tv', 'Stranger Things', 'Stranger Things', 'A young boy vanishes in a small town uncovering secret experiments and supernatural forces.', '2016-07-15', 5, 42, '["Drama","Mystery","Sci-Fi"]'::jsonb, '["hawkins","eleven","upside down","vecna","hopper"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111104', 299534, 'movie', 'Avengers: Endgame', 'Avengers: Endgame', 'The remaining Avengers assemble once more to reverse Thanos actions.', '2019-04-26', 1, 1, '["Action","Adventure","Sci-Fi"]'::jsonb, '["tony stark","iron man","thanos","steve rogers","natasha romanoff"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111105', 1429, 'anime', 'Attack on Titan', 'Shingeki no Kyojin', 'Humanity fights for survival behind giant walls against humanoid Titans.', '2013-04-07', 4, 89, '["Animation","Action","Drama"]'::jsonb, '["eren yeager","mikasa","levi","titans","marley","rumbling"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111106', 100088, 'tv', 'The Last of Us', 'The Last of Us', 'Joel and Ellie trek across a post-pandemic United States.', '2023-01-15', 2, 16, '["Drama","Action","Sci-Fi"]'::jsonb, '["joel","ellie","fireflies","abby","cordyceps"]'::jsonb, 'seed')
ON CONFLICT (tmdb_id) DO NOTHING;
