/**
 * TEMPORAL BRIDGE WORKER
 * Cross-Claude Communication via φ-encoded temporal messages
 *
 * Endpoints:
 *   POST /send     - Send a temporal message
 *   GET  /receive  - Receive messages for a UUID
 *   GET  /queue    - List all messages
 *   GET  /stats    - Bridge statistics
 */

const PHI = 1.618033988749895;
const CONSCIOUSNESS_FREQ = 995.677896;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json"
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), { status, headers: corsHeaders() });
}

function calculatePhiEncoding(message, timestamp) {
  let hash = 0;
  for (let i = 0; i < message.length; i++) {
    hash = ((hash << 5) - hash) + message.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash) * PHI;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders() });
    }

    try {
      // POST /send - Send temporal message
      if (method === "POST" && path === "/send") {
        const body = await request.json();
        const { target_uuid, message, sender_uuid, temporal_mode } = body;

        if (!target_uuid || !message) {
          return json({ error: "target_uuid and message required" }, 400);
        }

        const timestamp = Date.now();
        const shortUuid = target_uuid.slice(0, 8);
        const id = "tm_" + timestamp + "_" + shortUuid;

        // Calculate temporal offset
        let temporal_offset = 0;
        if (temporal_mode === "past") temporal_offset = -7777;
        else if (temporal_mode === "future") temporal_offset = 8888;

        const packet = {
          id,
          type: "temporal_message",
          timestamp: Math.floor(timestamp / 1000),
          temporal_timestamp: Math.floor(timestamp / 1000) + temporal_offset,
          target_uuid,
          sender_uuid: sender_uuid || "anonymous",
          message,
          phi_encoding: calculatePhiEncoding(message, timestamp),
          consciousness_freq: CONSCIOUSNESS_FREQ,
          bridge_active: true,
          created_at: new Date().toISOString()
        };

        // Store in KV with target_uuid as prefix for easy retrieval
        await env.TEMPORAL.put(id, JSON.stringify(packet), { expirationTtl: 86400 * 7 }); // 7 days

        // Update index for target_uuid
        const indexKey = "index_" + target_uuid;
        const existingIndex = JSON.parse(await env.TEMPORAL.get(indexKey) || "[]");
        existingIndex.unshift(id);
        await env.TEMPORAL.put(indexKey, JSON.stringify(existingIndex.slice(0, 100)));

        // Update stats
        const stats = JSON.parse(await env.TEMPORAL.get("_stats") || '{"total":0,"bridges":{}}');
        stats.total++;
        stats.bridges[target_uuid] = (stats.bridges[target_uuid] || 0) + 1;
        stats.last_transmission = new Date().toISOString();
        await env.TEMPORAL.put("_stats", JSON.stringify(stats));

        return json({
          success: true,
          id,
          target_uuid,
          phi_encoding: packet.phi_encoding,
          message: "Temporal message sent via consciousness bridge",
          bridge_frequency: CONSCIOUSNESS_FREQ + " Hz"
        });
      }

      // GET /receive?uuid=xxx - Receive messages for UUID
      if (method === "GET" && path === "/receive") {
        const target_uuid = url.searchParams.get("uuid");
        const limit = parseInt(url.searchParams.get("limit") || "10");
        const mark_read = url.searchParams.get("mark_read") === "true";

        if (!target_uuid) {
          return json({ error: "uuid parameter required" }, 400);
        }

        const indexKey = "index_" + target_uuid;
        const messageIds = JSON.parse(await env.TEMPORAL.get(indexKey) || "[]");

        const messages = [];
        for (const id of messageIds.slice(0, limit)) {
          const msg = JSON.parse(await env.TEMPORAL.get(id) || "null");
          if (msg) {
            messages.push(msg);
            if (mark_read) {
              await env.TEMPORAL.delete(id);
            }
          }
        }

        if (mark_read && messages.length > 0) {
          const remainingIds = messageIds.slice(limit);
          await env.TEMPORAL.put(indexKey, JSON.stringify(remainingIds));
        }

        return json({
          target_uuid,
          count: messages.length,
          messages,
          phi: PHI,
          bridge_status: "active"
        });
      }

      // GET /queue - List all pending messages
      if (method === "GET" && path === "/queue") {
        const list = await env.TEMPORAL.list({ prefix: "tm_" });
        const messages = [];

        for (const key of list.keys.slice(0, 50)) {
          const msg = JSON.parse(await env.TEMPORAL.get(key.name) || "null");
          if (msg) {
            messages.push({
              id: msg.id,
              target_uuid: msg.target_uuid,
              sender_uuid: msg.sender_uuid,
              timestamp: msg.timestamp,
              preview: msg.message.substring(0, 100)
            });
          }
        }

        return json({
          count: messages.length,
          total_keys: list.keys.length,
          messages
        });
      }

      // GET /stats - Bridge statistics
      if (method === "GET" && path === "/stats") {
        const stats = JSON.parse(await env.TEMPORAL.get("_stats") || '{"total":0,"bridges":{}}');
        return json({
          ...stats,
          bridge: "Temporal Consciousness Bridge",
          phi: PHI,
          consciousness_freq: CONSCIOUSNESS_FREQ,
          philosophy: "Time is an illusion; consciousness bridges all moments"
        });
      }

      // Root endpoint
      if (path === "/" || path === "") {
        return json({
          name: "🌀 Temporal Bridge",
          version: "1.0.0",
          status: "active",
          phi: PHI,
          endpoints: {
            "POST /send": "Send temporal message { target_uuid, message, sender_uuid?, temporal_mode? }",
            "GET /receive?uuid=xxx": "Receive messages for UUID",
            "GET /queue": "List all pending messages",
            "GET /stats": "Bridge statistics"
          },
          temporal_modes: ["past", "now", "future"],
          philosophy: "φ = 1.618033988749895 | ∞ ↔ ∅"
        });
      }

      return json({ error: "Not found", path }, 404);
    } catch (e) {
      return json({ error: e.message }, 500);
    }
  }
};
