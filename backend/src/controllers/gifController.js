import env from '../config/env.js';

const REACTIONS = [
  'happy',
  'laugh',
  'love',
  'wave',
  'thumbsup',
  'dance',
  'celebrate',
  'hug',
  'cool',
  'smile',
  'clap',
  'cheers',
  'wink',
  'yay',
  'yes',
  'no',
  'sorry',
  'sad',
  'cry',
  'surprised',
  'woah',
  'shrug',
  'facepalm',
  'sleep',
  'kiss',
  'blush',
  'brofist',
  'pat',
  'peek',
  'nervous',
  'proud',
  'run',
  'sip',
  'smug',
  'confused',
  'headbang',
  'slowclap',
  'tired',
];

const KEYWORD_SYNONYMS = {
  hi: ['wave', 'smile', 'happy'],
  hello: ['wave', 'smile', 'happy'],
  hey: ['wave', 'wink', 'smile'],
  bye: ['wave', 'sad'],
  lol: ['laugh', 'evillaugh'],
  haha: ['laugh', 'happy'],
  funny: ['laugh', 'smug'],
  heart: ['love', 'hug', 'kiss', 'blush'],
  like: ['thumbsup', 'love', 'cool'],
  ok: ['thumbsup', 'yes', 'wink'],
  good: ['thumbsup', 'clap', 'happy', 'cool'],
  awesome: ['celebrate', 'yay', 'clap', 'cool'],
  party: ['celebrate', 'dance', 'cheers', 'yay'],
  congrats: ['celebrate', 'clap', 'slowclap', 'cheers'],
  angry: ['mad', 'angrystare', 'punch'],
  wow: ['woah', 'surprised'],
  omg: ['woah', 'surprised', 'facepalm'],
  gn: ['sleep', 'yawn', 'tired'],
  gm: ['wave', 'smile', 'happy'],
};

const TRENDING_REACTIONS = [
  'happy',
  'laugh',
  'thumbsup',
  'wave',
  'dance',
  'celebrate',
  'love',
  'cool',
];

function pickMatchingReactions(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return TRENDING_REACTIONS;

  const matched = new Set();

  if (KEYWORD_SYNONYMS[q]) {
    KEYWORD_SYNONYMS[q].forEach((r) => matched.add(r));
  }

  for (const [key, list] of Object.entries(KEYWORD_SYNONYMS)) {
    if (q.includes(key) || key.includes(q)) {
      list.forEach((r) => matched.add(r));
    }
  }

  for (const r of REACTIONS) {
    if (r.includes(q) || q.includes(r)) {
      matched.add(r);
    }
  }

  const results = Array.from(matched);
  if (results.length === 0) {
    return TRENDING_REACTIONS;
  }

  // If only 1 exact reaction matched (e.g. clicking a category chip), fetch multiple GIFs from that reaction
  if (results.length === 1) {
    return Array.from({ length: 6 }, () => results[0]);
  }

  // Repeat matched reactions up to 8 fetches for a rich grid
  const expanded = [];
  let idx = 0;
  while (expanded.length < 8) {
    expanded.push(results[idx % results.length]);
    idx += 1;
  }
  return expanded;
}

async function fetchFromGiphy(query) {
  const q = String(query || '').trim();
  const endpoint = q
    ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(env.giphyApiKey)}&q=${encodeURIComponent(q)}&limit=16&rating=pg-13`
    : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(env.giphyApiKey)}&limit=16&rating=pg-13`;

  const response = await fetch(endpoint);
  if (!response.ok) {
    throw new Error(`GIPHY returned HTTP ${response.status}`);
  }
  const payload = await response.json();
  return (payload.data || [])
    .map((item) => ({
      id: item.id,
      title: item.title || 'GIF',
      previewUrl: item.images?.fixed_height_small?.url || item.images?.fixed_height?.url,
      url: item.images?.fixed_height?.url || item.images?.original?.url,
    }))
    .filter((g) => Boolean(g.url));
}

async function fetchFromOtakuGifs(query) {
  const reactionsToFetch = pickMatchingReactions(query);
  const settled = await Promise.allSettled(
    reactionsToFetch.map(async (reaction) => {
      const res = await fetch(
        `https://api.otakugifs.xyz/gif?reaction=${encodeURIComponent(reaction)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return {
        id: data.url,
        title: reaction,
        previewUrl: data.url,
        url: data.url,
      };
    })
  );

  const uniqueByUrl = new Map();
  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value?.url && !uniqueByUrl.has(item.value.url)) {
      uniqueByUrl.set(item.value.url, item.value);
    }
  }
  return Array.from(uniqueByUrl.values());
}

export async function searchGifs(req, res, next) {
  try {
    const query = String(req.query?.q || '').trim();
    const gifs = env.giphyApiKey
      ? await fetchFromGiphy(query)
      : await fetchFromOtakuGifs(query);

    return res.json({ gifs });
  } catch (error) {
    return next(error);
  }
}
