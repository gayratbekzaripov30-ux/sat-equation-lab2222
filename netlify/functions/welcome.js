const { getStore } = require("@netlify/blobs");
const crypto = require("node:crypto");

function responseHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
}

exports.handler = async function handler(event) {
  const origin = event.headers?.origin || event.headers?.Origin || "";
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: responseHeaders(origin), body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers: responseHeaders(origin), body: JSON.stringify({ error: "POST required" }) };

  let payload = {};
  try { payload = JSON.parse(event.body || "{}"); } catch (_) { payload = {}; }
  const visitorId = String(payload.visitorId || "").trim();
  if (visitorId.length < 12 || visitorId.length > 160) return { statusCode: 400, headers: responseHeaders(origin), body: JSON.stringify({ error: "visitorId required" }) };

  const store = getStore("sat-equation-analytics");
  const digest = crypto.createHash("sha256").update(visitorId).digest("hex");
  const key = `visitor/${digest}`;
  const existing = await store.get(key);
  const isNew = !existing;
  if (isNew) await store.set(key, JSON.stringify({ firstWelcomeAt: new Date().toISOString() }));
  const listing = await store.list({ prefix: "visitor/" });
  const uniqueVisitors = listing.blobs.length;

  let telegramSent = false;
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    const message = `SAT Lab: a user pressed Continue. Unique visitors: #${uniqueVisitors}.`;
    const telegram = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: message }),
    });
    telegramSent = telegram.ok;
  }

  return { statusCode: 200, headers: responseHeaders(origin), body: JSON.stringify({ uniqueVisitors, isNew, telegramSent }) };
};
