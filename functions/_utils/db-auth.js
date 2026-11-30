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

const SESSION_IDLE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_RENEW_THROTTLE_MS = 6 * 60 * 60 * 1000;
const SESSION_KV_PREFIX = "session:";

export async function verifyToken(req, env, ctx = null) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;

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

  const now = Date.now();
  const kvKey = `${SESSION_KV_PREFIX}${sid}`;
  let session = await env.KV.get(kvKey, { type: "json" });
  const fromKv = Boolean(session);

  if (!session) {
    try {
      const row = await env.DB.prepare(
        "SELECT user_id, last_active_at, expires_at FROM user_sessions WHERE sid = ?"
      )
        .bind(sid)
        .first();
      if (row) {
        session = {
          userId: Number(row.user_id),
          lastActiveAt: Number(row.last_active_at),
          expiresAt: Number(row.expires_at),
        };
      }
    } catch {
      return null;
    }
  }

  if (!session || session.userId !== uid || now > session.expiresAt) {
    return null;
  }

  const shouldRenew = now - session.lastActiveAt >= SESSION_RENEW_THROTTLE_MS;
  if (shouldRenew || !fromKv) {
    const nextLastActive = shouldRenew ? now : session.lastActiveAt;
    const nextExpiresAt = shouldRenew ? now + SESSION_IDLE_TTL_MS : session.expiresAt;
    const ttlSeconds = Math.max(60, Math.ceil((nextExpiresAt - now) / 1000));

    const tasks = [
      env.KV.put(
        kvKey,
        JSON.stringify({ userId: uid, lastActiveAt: nextLastActive, expiresAt: nextExpiresAt }),
        { expirationTtl: ttlSeconds }
      ),
    ];
    if (shouldRenew) {
      tasks.push(
        env.DB.prepare(
          "UPDATE user_sessions SET last_active_at = ?, expires_at = ? WHERE sid = ?"
        )
          .bind(nextLastActive, nextExpiresAt, sid)
          .run()
      );
    }

    const renewPromise = Promise.all(tasks);
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(renewPromise);
    else await renewPromise;
  }

  return { id: uid, sid };
}
