const ACCOUNT_API_ORIGIN = "https://account.satinau.cn";

export function buildCorsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const isAllowedOrigin = /^https:\/\/(?:[a-zA-Z0-9-]+\.)*satinau\.cn(?::\d+)?$/.test(origin);
  return {
    "Access-Control-Allow-Origin": isAllowedOrigin ? origin : "https://satinau.cn",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin",
  };
}

export function json(cors, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

export function error(cors, msg, status = 400) {
  return json(cors, { error: msg }, status);
}

// 统一调用 SatinAu-Account Worker 接口：优先使用 Service Binding (ACCOUNT_SERVICE)，未配置时自动回退公网域名
async function fetchAccountApi(env, path, init = {}) {
  if (env.ACCOUNT_SERVICE && typeof env.ACCOUNT_SERVICE.fetch === "function") {
    const internalUrl = new URL(path, "https://account.internal").toString();
    return env.ACCOUNT_SERVICE.fetch(internalUrl, init);
  }
  const publicUrl = new URL(path, ACCOUNT_API_ORIGIN).toString();
  return fetch(publicUrl, init);
}

export async function verifyToken(req, env, ctx = null) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;

  // 本地快速格式预检，避免匿名或畸形凭证产生无效跨服务调用
  let payload;
  try {
    const token = authHeader.slice(7).trim();
    payload = JSON.parse(atob(token));
  } catch {
    return null;
  }

  const uid = Number(payload?.uid);
  const sid = typeof payload?.sid === "string" ? payload.sid : "";
  if (!Number.isInteger(uid) || uid <= 0 || !/^[0-9a-f]{64}$/.test(sid)) {
    return null;
  }

  try {
    const res = await fetchAccountApi(env, "/api/auth/verify", {
      method: "GET",
      headers: { Authorization: authHeader },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const verifiedId = Number(data?.id ?? data?.userId);
    if (!data?.ok || !Number.isInteger(verifiedId) || verifiedId <= 0) {
      return null;
    }
    return { id: verifiedId, sid: data.sid || sid };
  } catch (err) {
    console.error("Account verifyToken failed:", err);
    return null;
  }
}

export async function fetchPublicUsers(env, userIds) {
  const ids = Array.from(
    new Set(
      (Array.isArray(userIds) ? userIds : [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  ).slice(0, 100);

  if (ids.length === 0) return {};

  try {
    const res = await fetchAccountApi(env, `/api/users/public?ids=${ids.join(",")}`, {
      method: "GET",
    });
    if (!res.ok) return {};
    const data = await res.json();
    return data && typeof data.users === "object" && data.users !== null ? data.users : {};
  } catch (err) {
    console.warn("Account fetchPublicUsers failed:", err);
    return {};
  }
}
