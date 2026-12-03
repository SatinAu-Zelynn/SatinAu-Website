/*
  Cloudflare Pages Function - Steam Recently Played Games API
  接口路由: /api/steam/recent
  功能: 调用 Steam 官方 Web API 获取指定用户近两周游玩的在线游戏数据，不足 3 款时按总游戏时长从高到低补足
*/

const MIN_DISPLAY_GAMES = 3;
const STEAM_ASSET_FASTLY = 'https://shared.fastly.steamstatic.com/store_item_assets/';
const STEAM_ASSET_AKAMAI = 'https://shared.akamai.steamstatic.com/store_item_assets/';

function resolveStoreAssetUrl(assets, filename, root = STEAM_ASSET_FASTLY) {
  if (!assets || !assets.asset_url_format || !filename) return '';
  if (/^https?:\/\//i.test(filename)) return filename;
  const relativePath = assets.asset_url_format
    .replace('${FILENAME}', filename)
    .replace(/^\/+/, '');
  return `${root}${relativePath}`;
}

async function fetchStoreAssetsByCountry(appIds, countryCode, headers) {
  if (!appIds.length) return new Map();

  const inputJson = {
    ids: appIds.map(appid => ({ appid: Number(appid) })),
    context: {
      language: 'schinese',
      country_code: countryCode,
      steam_realm: 1
    },
    data_request: {
      include_assets: true,
      include_assets_without_overrides: true
    }
  };

  const itemsUrl = `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(inputJson))}`;
  const res = await fetch(itemsUrl, {
    headers,
    signal: AbortSignal.timeout(4000)
  });
  if (!res.ok) return new Map();

  const json = await res.json();
  const storeItems = json?.response?.store_items || [];
  const assetMap = new Map();

  for (const item of storeItems) {
    const assets = item?.assets || item?.assets_without_overrides;
    if (item?.appid && assets?.asset_url_format) {
      assetMap.set(Number(item.appid), assets);
    }
  }
  return assetMap;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=600, s-maxage=600'
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ success: false, message: 'Method Not Allowed' }), {
      status: 405,
      headers: corsHeaders
    });
  }

  // Steam 认证参数：优先查询参数，其次 Cloudflare 环境变量
  const steamid = url.searchParams.get('steamid') || env.STEAM_ID || '';
  const apiKey = url.searchParams.get('key') || env.STEAM_API_KEY || '';

  // 若未配置 API Key 或 Steam ID，返回友好的未配置状态及指引
  if (!apiKey || !steamid) {
    return new Response(JSON.stringify({
      success: false,
      configured: false,
      code: 'CONFIG_REQUIRED',
      message: 'Steam API 需要配置 STEAM_API_KEY 与 STEAM_ID 环境变量或参数',
      total_count: 0,
      games: []
    }), {
      status: 200,
      headers: corsHeaders
    });
  }

  try {
    const steamApiUrl = `https://api.steampowered.com/IPlayerService/GetRecentlyPlayedGames/v1/?key=${encodeURIComponent(apiKey)}&steamid=${encodeURIComponent(steamid)}&format=json&count=10`;
    const steamHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
    };

    const res = await fetch(steamApiUrl, { headers: steamHeaders });

    if (!res.ok) {
      return new Response(JSON.stringify({
        success: false,
        configured: true,
        message: `Steam API responded with status ${res.status}`,
        total_count: 0,
        games: []
      }), {
        status: 200,
        headers: corsHeaders
      });
    }

    const data = await res.json();
    const recentRawGames = Array.isArray(data.response?.games) ? data.response.games : [];

    const combinedRawGames = [];
    const seenAppIds = new Set();

    for (const game of recentRawGames) {
      const appId = Number(game?.appid);
      if (!appId || seenAppIds.has(appId)) continue;
      seenAppIds.add(appId);
      combinedRawGames.push({ ...game, is_recent: true });
    }

    // 近两周游玩的游戏不足 3 款时，拉取已拥有游戏列表按总时长从高到低补足
    if (combinedRawGames.length < MIN_DISPLAY_GAMES) {
      try {
        const ownedGamesUrl = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(apiKey)}&steamid=${encodeURIComponent(steamid)}&include_appinfo=true&include_played_free_games=true&format=json`;
        const ownedRes = await fetch(ownedGamesUrl, { headers: steamHeaders });

        if (ownedRes.ok) {
          const ownedData = await ownedRes.json();
          const ownedGames = Array.isArray(ownedData.response?.games) ? ownedData.response.games : [];
          const fallbackGames = ownedGames
            .filter(game => {
              const appId = Number(game?.appid);
              return appId && !seenAppIds.has(appId);
            })
            .sort((a, b) => (Number(b.playtime_forever) || 0) - (Number(a.playtime_forever) || 0));

          const needed = MIN_DISPLAY_GAMES - combinedRawGames.length;
          for (const game of fallbackGames.slice(0, needed)) {
            seenAppIds.add(Number(game.appid));
            combinedRawGames.push({ ...game, is_recent: false });
          }
        }
      } catch (e) {
        // 获取已拥有游戏列表异常时保留已有的近期游戏数据
      }
    }

    const appIds = combinedRawGames.map(g => Number(g.appid)).filter(Boolean);
    let assetMap = new Map();

    try {
      assetMap = await fetchStoreAssetsByCountry(appIds, 'CN', steamHeaders);
      const missingIds = appIds.filter(id => !assetMap.has(id));
      if (missingIds.length > 0) {
        const fallbackMap = await fetchStoreAssetsByCountry(missingIds, 'US', steamHeaders);
        for (const [id, assets] of fallbackMap.entries()) {
          assetMap.set(id, assets);
        }
      }
    } catch (e) {
      // 商店资源接口异常或超时时静默回退到固定路径
    }

    const games = combinedRawGames.map(game => {
      const assets = assetMap.get(Number(game.appid));
      const headerFile = assets?.header || assets?.main_capsule || assets?.library_header || assets?.small_capsule || '';
      const capsuleFile = assets?.main_capsule || assets?.header || assets?.small_capsule || '';

      const headerImage = resolveStoreAssetUrl(assets, headerFile, STEAM_ASSET_FASTLY)
        || `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/header.jpg`;
      const capsuleImage = resolveStoreAssetUrl(assets, capsuleFile, STEAM_ASSET_AKAMAI)
        || `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/capsule_616x353.jpg`;

      return {
        appid: game.appid,
        name: game.name || `App ${game.appid}`,
        playtime_2weeks: game.playtime_2weeks || 0, // 分钟
        playtime_forever: game.playtime_forever || 0, // 分钟
        is_recent: Boolean(game.is_recent),
        icon_url: game.img_icon_url
          ? `https://media.steampowered.com/steamcommunity/public/images/apps/${game.appid}/${game.img_icon_url}.jpg`
          : '',
        header_image: headerImage,
        capsule_image: capsuleImage,
        store_url: `https://store.steampowered.com/app/${game.appid}/`
      };
    });

    return new Response(JSON.stringify({
      success: true,
      configured: true,
      steamid: steamid,
      total_count: Math.max(data.response?.total_count || 0, games.length),
      recent_count: recentRawGames.length,
      games: games
    }), {
      status: 200,
      headers: corsHeaders
    });
  } catch (err) {
    return new Response(JSON.stringify({
      success: false,
      configured: true,
      message: 'Failed to fetch Steam games: ' + (err.message || err),
      total_count: 0,
      games: []
    }), {
      status: 200,
      headers: corsHeaders
    });
  }
}
