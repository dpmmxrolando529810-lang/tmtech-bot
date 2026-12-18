// src/tg.ts
var EFFECT_CELEBRATION = "5046509860389126442";
function copyBtn(label, value, style = "primary") {
  const clean = String(value ?? "").trim();
  if (!clean || clean.length > 256) return null;
  return { text: label, copy_text: { text: clean }, style };
}
function formatProtectedKeyHtml(keyText) {
  const raw = (keyText || "").trim();
  if (!raw) return "";
  const passRegex = /((?:pass|password|pwd|pw|pin)\s*[:=\-]\s*)([^\s|\n,;]+)/i;
  if (passRegex.test(raw)) {
    return raw.split(/\r?\n/).map((line) => {
      const m = line.match(passRegex);
      if (!m) return `<code>${escHtml(line)}</code>`;
      const idx = m.index ?? 0;
      const before = line.slice(0, idx) + m[1];
      const secret = m[2];
      const after = line.slice(idx + m[0].length);
      return `<code>${escHtml(before)}</code><tg-spoiler><code>${escHtml(secret)}</code></tg-spoiler>${after ? `<code>${escHtml(after)}</code>` : ""}`;
    }).join("\n");
  }
  const lines = raw.split(/\r?\n/);
  if (lines.length === 1) {
    const sep = lines[0].match(/^([^\s@]+@[^\s@]+\.[^\s@]+)(\s*[:|/]\s*)(\S+)$/);
    if (sep) {
      return `<code>${escHtml(sep[1] + sep[2])}</code><tg-spoiler><code>${escHtml(sep[3])}</code></tg-spoiler>`;
    }
  }
  return `<tg-spoiler><code>${escHtml(raw)}</code></tg-spoiler>`;
}
function buildCredentialCopyRows(keyText, orderNo) {
  const rows = [];
  const raw = (keyText || "").trim();
  if (raw) {
    let email = "";
    let pass = "";
    const emailLabel = raw.match(/(?:email|mail|e-mail|user|username|account|login)\s*[:=\-]\s*([^\s|\n,;]+)/i);
    const passLabel = raw.match(/(?:pass|password|pwd|pw|pin)\s*[:=\-]\s*([^\s|\n,;]+)/i);
    if (emailLabel?.[1] && passLabel?.[1]) {
      email = emailLabel[1].trim();
      pass = passLabel[1].trim();
    } else {
      const firstLine = raw.split(/\r?\n/)[0]?.trim() || "";
      const sepMatch = firstLine.match(/^([^\s@]+@[^\s@]+\.[^\s@]+)\s*[:|/]\s*(\S+)$/);
      if (sepMatch) {
        email = sepMatch[1].trim();
        pass = sepMatch[2].trim();
      }
    }
    if (email && pass) {
      const row = [];
      const eb = copyBtn("\u{1F4E7} Copy Email", email, "primary");
      const pb = copyBtn("\u{1F511} Copy Password", pass, "primary");
      if (eb) row.push(eb);
      if (pb) row.push(pb);
      if (row.length) rows.push(row);
    } else if (raw.length <= 256) {
      const kb = copyBtn("\u{1F4CB} Copy Account / Key", raw, "primary");
      if (kb) rows.push([kb]);
    }
  }
  if (orderNo) {
    const ob = copyBtn("\u{1F516} Copy Order ID", orderNo, "primary");
    if (ob) rows.push([ob]);
  }
  return rows;
}
function escHtml(text) {
  return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function fmtMmtDateTimeWithAge(unixSec) {
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const d = new Date((unixSec + 23400) * 1e3);
  const day = d.getUTCDate();
  const mon = MONTHS[d.getUTCMonth()] || "";
  const h24 = d.getUTCHours();
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  const diff = Math.max(0, nowSec() - unixSec);
  const age = diff < 60 ? "Just now" : diff < 3600 ? `${Math.floor(diff / 60)}m ago` : diff < 86400 ? `${Math.floor(diff / 3600)}h ago` : `${Math.floor(diff / 86400)}d ago`;
  return `${day} ${mon}, ${h12}:${min} ${ampm} MMT \xB7 ${age}`;
}
function fmtMmk(amount) {
  return `${Math.round(amount).toLocaleString("en-US")} MMK`;
}
function nowSec() {
  return Math.floor(Date.now() / 1e3);
}
function genCode(prefix) {
  const d = /* @__PURE__ */ new Date();
  const ymd = d.getUTCFullYear().toString().slice(-2) + String(d.getUTCMonth() + 1).padStart(2, "0") + String(d.getUTCDate()).padStart(2, "0");
  const rand = Math.floor(1e3 + Math.random() * 9e3);
  return `${prefix}-${ymd}-${rand}`;
}
async function tgCall(env, method, payload) {
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  try {
    return await res.json();
  } catch {
    return { ok: false, description: `HTTP ${res.status}` };
  }
}
async function sendMessage(env, chatId, text, replyMarkup, extra) {
  const payload = {
    chat_id: chatId,
    text: text.slice(0, 4090),
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...replyMarkup ? { reply_markup: replyMarkup } : {},
    ...extra ?? {}
  };
  let res = await tgCall(env, "sendMessage", payload);
  if (!res.ok && payload.message_effect_id) {
    delete payload.message_effect_id;
    res = await tgCall(env, "sendMessage", payload);
  }
  return { ok: res.ok, messageId: res.result?.message_id };
}
async function editMessageText(env, chatId, messageId, text, replyMarkup) {
  const res = await tgCall(env, "editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: text.slice(0, 4090),
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...replyMarkup ? { reply_markup: replyMarkup } : {}
  });
  if (!res.ok) {
    if (res.description?.includes("there is no text in the message")) {
      void deleteMessage(env, chatId, messageId);
      const sent = await sendMessage(env, chatId, text, replyMarkup);
      return sent.ok;
    }
  }
  return res.ok;
}
async function editMessageMedia(env, chatId, messageId, photoUrl, caption, replyMarkup) {
  const res = await tgCall(env, "editMessageMedia", {
    chat_id: chatId,
    message_id: messageId,
    media: {
      type: "photo",
      media: photoUrl,
      caption: caption.slice(0, 1020),
      parse_mode: "HTML"
    },
    ...replyMarkup ? { reply_markup: replyMarkup } : {}
  });
  return res.ok;
}
async function sendPhoto(env, chatId, photo, caption, replyMarkup) {
  const res = await tgCall(env, "sendPhoto", {
    chat_id: chatId,
    photo,
    caption: caption.slice(0, 1020),
    parse_mode: "HTML",
    ...replyMarkup ? { reply_markup: replyMarkup } : {}
  });
  return { ok: res.ok, messageId: res.result?.message_id };
}
async function answerCallback(env, callbackId, text, showAlert = false) {
  await tgCall(env, "answerCallbackQuery", {
    callback_query_id: callbackId,
    ...text ? { text: text.slice(0, 190), show_alert: showAlert } : {}
  });
}
async function checkChannelMember(env, channel, userId) {
  const chatId = channel.startsWith("@") || channel.startsWith("-") ? channel : `@${channel}`;
  const res = await tgCall(env, "getChatMember", {
    chat_id: chatId,
    user_id: userId
  });
  if (!res.ok || !res.result) return true;
  return ["creator", "administrator", "member", "restricted"].includes(res.result.status);
}
async function setWebhook(env, webhookUrl, secretToken) {
  const res = await tgCall(env, "setWebhook", {
    url: webhookUrl,
    allowed_updates: ["message", "callback_query", "business_connection", "business_message"],
    ...secretToken ? { secret_token: secretToken } : {}
  });
  await tgCall(env, "setMyCommands", {
    scope: { type: "all_private_chats" },
    commands: [
      { command: "start", description: "\u1015\u1004\u103A\u1019 Menu \u1016\u103D\u1004\u1037\u103A\u101B\u1014\u103A" },
      { command: "orders", description: "\u1000\u103B\u103D\u1014\u103A\u102F\u1015\u103A\u104F Order \u1019\u103B\u102C\u1038\u1000\u103C\u100A\u1037\u103A\u101B\u1014\u103A" },
      { command: "wallet", description: "Wallet \u101C\u1000\u103A\u1000\u103B\u1014\u103A\u1004\u103D\u1031 / \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u101B\u1014\u103A" },
      { command: "search", description: "Product \u101B\u103E\u102C\u1016\u103D\u1031\u101B\u1014\u103A" },
      { command: "track", description: "Order \u1014\u1036\u1015\u102B\u1010\u103A\u1016\u103C\u1004\u1037\u103A \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1005\u1005\u103A\u101B\u1014\u103A" }
    ]
  });
  const adminIds = (env.ADMIN_TELEGRAM_ID || "").split(",").map((s) => s.trim()).filter(Boolean);
  for (const aid of adminIds) {
    await tgCall(env, "setMyCommands", {
      scope: { type: "chat", chat_id: Number(aid) || aid },
      commands: [
        { command: "admin", description: "Admin Panel \u1016\u103D\u1004\u1037\u103A\u101B\u1014\u103A" },
        { command: "orders", description: "\u1000\u103B\u103D\u1014\u103A\u102F\u1015\u103A\u104F Order \u1019\u103B\u102C\u1038\u1000\u103C\u100A\u1037\u103A\u101B\u1014\u103A" },
        { command: "wallet", description: "Wallet \u101C\u1000\u103A\u1000\u103B\u1014\u103A\u1004\u103D\u1031 / \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u101B\u1014\u103A" },
        { command: "search", description: "Product \u101B\u103E\u102C\u1016\u103D\u1031\u101B\u1014\u103A" },
        { command: "track", description: "Order \u1014\u1036\u1015\u102B\u1010\u103A\u1016\u103C\u1004\u1037\u103A \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1005\u1005\u103A\u101B\u1014\u103A" },
        { command: "start", description: "\u1015\u1004\u103A\u1019 Menu \u1016\u103D\u1004\u1037\u103A\u101B\u1014\u103A" }
      ]
    });
  }
  return { ok: res.ok, description: res.description };
}
async function deleteMessage(env, chatId, messageId) {
  await tgCall(env, "deleteMessage", { chat_id: chatId, message_id: messageId });
}
var cachedBotUsername = "";
async function getBotUsername(env) {
  if (cachedBotUsername) return cachedBotUsername;
  const res = await tgCall(env, "getMe", {});
  if (res.ok && res.result?.username) {
    cachedBotUsername = res.result.username;
  }
  return cachedBotUsername;
}
async function reactMessage(env, chatId, messageId, emoji) {
  if (!messageId) return;
  try {
    await tgCall(env, "setMessageReaction", {
      chat_id: chatId,
      message_id: messageId,
      reaction: [{ type: "emoji", emoji }]
    });
  } catch {
  }
}
async function downloadTgFileBytes(env, fileId) {
  try {
    const info = await tgCall(env, "getFile", {
      file_id: fileId
    });
    const fp = info.result?.file_path;
    if (!info.ok || !fp) return null;
    if (info.result?.file_size && info.result.file_size > 4e6) return null;
    const res = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${fp}`);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength > 4e6) return null;
    const mime = fp.endsWith(".png") ? "image/png" : fp.endsWith(".webp") ? "image/webp" : "image/jpeg";
    return { bytes: new Uint8Array(buf), mime };
  } catch {
    return null;
  }
}
async function sendChatAction(env, chatId, action = "typing", businessConnectionId) {
  try {
    await tgCall(env, "sendChatAction", {
      chat_id: chatId,
      action,
      ...businessConnectionId ? { business_connection_id: businessConnectionId } : {}
    });
  } catch {
  }
}
async function getWebhookInfo(env) {
  const res = await tgCall(env, "getWebhookInfo", {});
  return { ok: res.ok, ...res.result ?? {} };
}
async function sendMessageDraft(env, chatId, draftId, text, canStop = true) {
  try {
    const res = await tgCall(env, "sendMessageDraft", {
      chat_id: chatId,
      draft_id: draftId,
      text: text.slice(0, 4090),
      parse_mode: "HTML",
      ...canStop ? { can_stop: true } : {}
    });
    return res.ok;
  } catch {
    return false;
  }
}
function parseSplitMethod(pm) {
  const m = String(pm || "").match(/^split_(kpay|mmqr):(\d+)$/);
  if (m) {
    return {
      isSplit: true,
      baseMethod: m[1],
      walletUsed: Number(m[2]) || 0
    };
  }
  if (pm === "wallet") return { isSplit: false, baseMethod: "wallet", walletUsed: 0 };
  if (pm === "mmqr") return { isSplit: false, baseMethod: "mmqr", walletUsed: 0 };
  return { isSplit: false, baseMethod: "kpay", walletUsed: 0 };
}

// src/bank_sms.ts
var ensuredBankSms = false;
async function ensureBankSmsTable(env) {
  if (ensuredBankSms) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS bot_bank_sms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        channel TEXT NOT NULL,
        amount INTEGER NOT NULL,
        txid_last6 TEXT NOT NULL,
        raw_text TEXT,
        matched_ref TEXT,
        created_at INTEGER NOT NULL
      )`
    ).run();
    await env.DB.prepare(
      "CREATE INDEX IF NOT EXISTS idx_bank_sms_tx ON bot_bank_sms (txid_last6, created_at)"
    ).run();
    ensuredBankSms = true;
  } catch {
  }
}
function normalizeMyanmarDigits(s) {
  return s.replace(/[၀-၉]/g, (ch) => String(ch.charCodeAt(0) - 4160));
}
function parseBankNotification(raw, appHint) {
  const text = normalizeMyanmarDigits(raw || "").trim();
  if (!text || text.length < 8) return null;
  if (/\b(transferred\s+to|sent\s+to|paid\s+to|payment\s+to|withdrawn|debited|cash\s*out)\b/i.test(text) || /လွှဲပေးပြီး|ပေးချေပြီး|ထုတ်ယူပြီး|ငွေလွှဲပြီး/.test(text)) {
    if (!/\b(received|credited|incoming)\b/i.test(text) && !/လက်ခံရရှိ|ဝင်ငွေ|ငွေဝင်/.test(text)) {
      return null;
    }
  }
  const hint = (appHint || "").toLowerCase();
  let channel = "other";
  if (hint.includes("kpay") || hint.includes("kbz") || /kbzpay|kbz\s*pay|kpay/i.test(text)) {
    channel = "kpay";
  } else if (hint.includes("wave") || /wavepay|wave\s*money|wave/i.test(text)) {
    channel = "wave";
  }
  const amtMatch = text.match(/(?:received|credited|amount|ငွေပမာဏ|လက်ခံရရှိ|ဝင်ငွေ|\+)[\s:]*([0-9][0-9,]{2,10})(?:\.\d{1,2})?\s*(?:mmk|ks|kyats?|ကျပ်)?/i) || text.match(/([0-9][0-9,]{2,10})(?:\.\d{1,2})?\s*(?:mmk|ks|kyats?|ကျပ်)/i);
  if (!amtMatch) return null;
  const amount = Math.round(Number(amtMatch[1].replace(/,/g, "")));
  if (!Number.isFinite(amount) || amount < 100 || amount > 1e8) return null;
  const txLabelMatch = text.match(
    /(?:trans(?:action)?\s*(?:id|no\.?|ref)?|txid|ref(?:erence)?\s*(?:no\.?|id)?|လုပ်ဆောင်ချက်အမှတ်|အမှတ်စဉ်)[\s:#-]*([A-Za-z0-9]{6,26})/i
  );
  let fullTx = txLabelMatch ? txLabelMatch[1] : "";
  if (!fullTx) {
    const longNums = [...text.matchAll(/\b(\d{10,24})\b/g)].map((m) => m[1]);
    if (longNums.length) {
      longNums.sort((a, b) => b.length - a.length);
      fullTx = longNums[0];
    }
  }
  const txidLast6 = fullTx && fullTx.length >= 6 ? fullTx.slice(-6).toUpperCase() : "NOTX";
  return { channel, amount, txidLast6 };
}
async function handleBankSmsWebhook(request, env) {
  const url = new URL(request.url);
  const expectedSecret = env.WEBHOOK_SECRET || "tmtech2026secret";
  const provided = url.searchParams.get("secret") || request.headers.get("x-webhook-secret") || request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (provided !== expectedSecret) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  let rawText = "";
  let appHint = url.searchParams.get("app") || "";
  const ct = (request.headers.get("content-type") || "").toLowerCase();
  if (ct.includes("application/json")) {
    const body = await request.json().catch(() => ({}));
    rawText = String(body.text || body.message || body.body || body.notification || "");
    if (body.app) appHint = String(body.app);
  } else {
    rawText = await request.text().catch(() => "");
  }
  const parsed = parseBankNotification(rawText, appHint);
  if (!parsed) {
    return Response.json({ ok: true, saved: false, reason: "ignored_or_unparsed" });
  }
  await ensureBankSmsTable(env);
  const now = nowSec();
  const dedupWindow = parsed.txidLast6 === "NOTX" ? 90 : 600;
  const dup = await env.DB.prepare(
    "SELECT id FROM bot_bank_sms WHERE amount = ? AND txid_last6 = ? AND created_at >= ? LIMIT 1"
  ).bind(parsed.amount, parsed.txidLast6, now - dedupWindow).first();
  if (dup) {
    return Response.json({ ok: true, saved: false, duplicate: true, ...parsed });
  }
  await env.DB.prepare(
    "INSERT INTO bot_bank_sms (channel, amount, txid_last6, raw_text, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(parsed.channel, parsed.amount, parsed.txidLast6, rawText.slice(0, 400), now).run();
  return Response.json({ ok: true, saved: true, ...parsed });
}
async function verifyAgainstBankSms(env, expectedAmount, txnRef, claimRef) {
  const cleanRef = (txnRef || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (expectedAmount <= 0 || cleanRef.length < 4) return "";
  const ref6 = cleanRef.slice(-6);
  await ensureBankSmsTable(env);
  const now = nowSec();
  const hasListener = await env.DB.prepare(
    "SELECT id FROM bot_bank_sms WHERE created_at >= ? LIMIT 1"
  ).bind(now - 7 * 86400).first();
  if (!hasListener) return "";
  const match = await env.DB.prepare(
    "SELECT id, channel, amount, matched_ref FROM bot_bank_sms WHERE txid_last6 = ? AND created_at >= ? ORDER BY id DESC LIMIT 1"
  ).bind(ref6, now - 48 * 3600).first();
  if (!match) {
    const amtMatch = await env.DB.prepare(
      "SELECT id, channel, amount, created_at FROM bot_bank_sms WHERE txid_last6 = 'NOTX' AND amount = ? AND matched_ref IS NULL AND created_at >= ? ORDER BY id DESC LIMIT 1"
    ).bind(expectedAmount, now - 1800).first();
    if (amtMatch) {
      await env.DB.prepare("UPDATE bot_bank_sms SET matched_ref = ? WHERE id = ?").bind(claimRef, amtMatch.id).run();
      const minsAgo = Math.max(1, Math.round((now - amtMatch.created_at) / 60));
      return `
\u{1F7E2} <b>KBZPAY NOTI MATCHED:</b> <code>${fmtMmk(amtMatch.amount)}</code> (${minsAgo}m ago \xB7 ${amtMatch.channel.toUpperCase()})`;
    }
    return `
\u{1F7E1} <b>Bank Notification \u1019\u1010\u103D\u1031\u1037\u101E\u1031\u1038\u1015\u102B</b> (KBZPay/Wave App \u1011\u1032 \u1005\u1005\u103A\u1015\u1031\u1038\u1015\u102B)`;
  }
  if (match.matched_ref && match.matched_ref !== claimRef) {
    return `
\u{1F6A8} <b>BANK SMS ALREADY USED (${escHtml(match.matched_ref)})!</b>`;
  }
  if (match.amount !== expectedAmount) {
    return `
\u26A0\uFE0F <b>BANK SMS AMOUNT MISMATCH:</b> \u1018\u100F\u103A\u101D\u1004\u103A\u1004\u103D\u1031 <code>${fmtMmk(match.amount)}</code> (Order: ${fmtMmk(expectedAmount)})`;
  }
  if (!match.matched_ref) {
    await env.DB.prepare("UPDATE bot_bank_sms SET matched_ref = ? WHERE id = ?").bind(claimRef, match.id).run();
  }
  return `
\u{1F7E2} <b>BANK SMS VERIFIED:</b> <code>${fmtMmk(match.amount)}</code> \xB7 TxID <code>...${escHtml(ref6)}</code> (${match.channel.toUpperCase()})`;
}
async function getRecentBankSmsCount(env) {
  await ensureBankSmsTable(env);
  const r = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_bank_sms WHERE created_at >= ?").bind(nowSec() - 7 * 86400).first();
  return r?.cnt ?? 0;
}

// src/supplier_workflow.ts
import { WorkflowEntrypoint } from "cloudflare:workers";

// src/supplier.ts
var BRAND_RULES = [
  ["ChatGPT", /\b(chatgpt|gpt|openai|sora|codex)\b/i],
  ["Gemini", /\b(gemini|google ai|google one|google ultra|veo)\b/i],
  ["Claude", /\b(claude|anthropic)\b/i],
  ["DeepSeek", /\bdeepseek\b/i],
  ["Kling AI", /\bkling\b/i],
  ["MiniMax", /\bminimax\b/i],
  ["Higgsfield", /\bhiggsfield\b/i],
  ["CapCut", /\bcapcut\b/i],
  ["Canva", /\bcanva\b/i],
  ["VPN", /\b(vpn|nordvpn|expressvpn|surfshark|purevpn|outline|v2ray|warp|mullvad|proton|hma|hidemyass|windscribe)\b/i],
  ["Netflix", /\bnetflix\b/i],
  ["Spotify", /\bspotify\b/i],
  ["YouTube", /\b(youtube|yt premium)\b/i],
  ["Adobe", /\b(adobe|photoshop|creative cloud|premiere|lightroom|illustrator)\b/i],
  ["Midjourney", /\bmidjourney\b/i],
  ["ElevenLabs", /\b(elevenlabs|11\s*labs)\b/i],
  ["Cursor", /\bcursor\b/i],
  ["Perplexity", /\bperplexity\b/i],
  ["Notion", /\bnotion\b/i],
  ["Telegram", /\b(telegram|tg premium)\b/i],
  ["Microsoft", /\b(office 365|microsoft|windows|copilot|xbox)\b/i],
  ["Disney+", /\bdisney\b/i],
  ["Prime Video", /\b(prime video|amazon prime)\b/i],
  ["Crunchyroll", /\bcrunchyroll\b/i],
  ["Apple", /\b(apple|icloud)\b/i],
  ["Discord", /\bdiscord\b/i],
  ["Steam", /\bsteam\b/i],
  ["TikTok", /\btiktok\b/i],
  ["Facebook", /\bfacebook\b/i],
  ["Instagram", /\binstagram\b/i],
  ["Grok / X", /\b(grok|xai|x premium|twitter)\b/i],
  ["Zoom", /\bzoom\b/i],
  ["Duolingo", /\bduolingo\b/i],
  ["Grammarly", /\bgrammarly\b/i],
  ["LinkedIn", /\blinkedin\b/i],
  ["Figma", /\bfigma\b/i],
  ["GitHub", /\bgithub\b/i],
  ["Suno", /\bsuno\b/i],
  ["Runway", /\brunway\b/i],
  ["Picsart", /\bpicsart\b/i],
  ["TradingView", /\btradingview\b/i],
  ["OTP & Email", /\b(otp|phone number|rent email|temp mail|sms verify)\b/i],
  ["Streaming", /\b(galaxy play|fpt play|vieon|iqiyi|wetv|viki|hbo|max)\b/i],
  ["AI Tools", /\b(muse ai|poe|character ai|gamma|heygen|synthesia|luma|hailuo|ideogram|leonardo|quillbot)\b/i]
];
var JUNK_CATEGORIES = /* @__PURE__ */ new Set([
  "account",
  "accounts",
  "upgrade_account",
  "upgrade",
  "slot",
  "slots",
  "product",
  "products",
  "digital",
  "service",
  "services",
  "item",
  "items",
  "goods",
  "general",
  "default",
  "other",
  "null",
  "undefined"
]);
function detectBrandCategory(name, rawCategory) {
  const hay = `${name} ${rawCategory ?? ""}`;
  for (const [brand, re] of BRAND_RULES) {
    if (re.test(hay)) return brand;
  }
  const clean = (rawCategory ?? "").trim();
  if (clean && clean.length <= 24 && !JUNK_CATEGORIES.has(clean.toLowerCase())) {
    return clean;
  }
  return "Other";
}
function calcMmkPrice(usd, fxRate, profitMmk) {
  const raw = usd * fxRate + profitMmk;
  return Math.max(1e3, Math.ceil(raw / 1e3) * 1e3);
}
var HD_ICON = (slug) => `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${slug}.png`;
var FAV_ICON = (domain) => `https://www.google.com/s2/favicons?domain=${domain}&sz=256`;
var BRAND_PHOTO_MAP = [
  [/\b(chatgpt|openai|gpt|sora)\b/i, HD_ICON("openai")],
  [/\b(gemini|google ai|google one|veo)\b/i, HD_ICON("google-gemini")],
  [/\b(claude|anthropic)\b/i, HD_ICON("claude-ai")],
  [/\bspotify\b/i, HD_ICON("spotify")],
  [/\bnetflix\b/i, HD_ICON("netflix")],
  [/\bcanva\b/i, HD_ICON("canva")],
  [/\b(adobe|photoshop|creative cloud|premiere|lightroom|illustrator)\b/i, HD_ICON("adobe")],
  [/\b(youtube|yt premium)\b/i, HD_ICON("youtube")],
  [/\bdiscord\b/i, HD_ICON("discord")],
  [/\b(telegram|tg premium)\b/i, HD_ICON("telegram")],
  [/\bnotion\b/i, HD_ICON("notion")],
  [/\bgithub\b/i, HD_ICON("github")],
  [/\bfigma\b/i, HD_ICON("figma")],
  [/\bsteam\b/i, HD_ICON("steam")],
  [/\b(office 365|microsoft|windows|copilot|xbox)\b/i, HD_ICON("microsoft")],
  [/\b(apple|icloud)\b/i, HD_ICON("apple")],
  [/\bdisney\b/i, HD_ICON("disney-plus")],
  [/\bnordvpn\b/i, HD_ICON("nordvpn")],
  [/\bexpressvpn\b/i, HD_ICON("expressvpn")],
  [/\bsurfshark\b/i, HD_ICON("surfshark")],
  [/\bproton\b/i, HD_ICON("proton-vpn")],
  [/\bmullvad\b/i, HD_ICON("mullvad-vpn")],
  [/\btiktok\b/i, HD_ICON("tiktok")],
  [/\bfacebook\b/i, HD_ICON("facebook")],
  [/\binstagram\b/i, HD_ICON("instagram")],
  [/\bzoom\b/i, HD_ICON("zoom")],
  [/\bduolingo\b/i, HD_ICON("duolingo")],
  [/\blinkedin\b/i, HD_ICON("linkedin")],
  [/\bcrunchyroll\b/i, HD_ICON("crunchyroll")],
  [/\bperplexity\b/i, HD_ICON("perplexity")],
  [/\bmidjourney\b/i, HD_ICON("midjourney")],
  [/\b(twitter|x premium)\b/i, HD_ICON("twitter")],
  [/\btwitch\b/i, HD_ICON("twitch")],
  [/\bdropbox\b/i, HD_ICON("dropbox")],
  [/\bcapcut\b/i, FAV_ICON("capcut.com")],
  [/\bcursor\b/i, FAV_ICON("cursor.com")],
  [/\bgrammarly\b/i, FAV_ICON("grammarly.com")],
  [/\b(elevenlabs|11\s*labs)\b/i, FAV_ICON("elevenlabs.io")],
  [/\b(grok|xai)\b/i, FAV_ICON("x.ai")],
  [/\b(prime video|amazon prime)\b/i, FAV_ICON("primevideo.com")],
  [/\b(hbo|max)\b/i, FAV_ICON("max.com")],
  [/\b(hma|hidemyass)\b/i, FAV_ICON("hidemyass.com")],
  [/\bwindscribe\b/i, FAV_ICON("windscribe.com")],
  [/\bsuno\b/i, FAV_ICON("suno.com")],
  [/\brunway\b/i, FAV_ICON("runwayml.com")],
  [/\bkling\b/i, FAV_ICON("klingai.com")],
  [/\bpoe\b/i, FAV_ICON("poe.com")],
  [/\bquillbot\b/i, FAV_ICON("quillbot.com")],
  [/\bpicsart\b/i, FAV_ICON("picsart.com")],
  [/\btradingview\b/i, FAV_ICON("tradingview.com")],
  [/\bchess\b/i, FAV_ICON("chess.com")],
  [/\bgoogle\b/i, HD_ICON("google")]
];
function getOfficialBrandPhotoUrl(name, category) {
  const hay = `${name} ${category || ""}`;
  for (const [re, url] of BRAND_PHOTO_MAP) {
    if (re.test(hay)) return url;
  }
  return null;
}
var WARRANTY_LINE_RE = /(?:^|\n)[^\n]{0,12}?(?:warranty(?:\s*hold)?|bảo\s*hành|гарантия)\s*[:\-]\s*([^\n]{2,60})/i;
function extractSupplierWarranty(it, name, description) {
  const explicit = pickStr(it, [
    "warranty",
    "warranty_hold",
    "warrantyHold",
    "warranty_text",
    "guarantee"
  ]);
  if (explicit) return explicit;
  const durRe = /\b(full\s+warranty|lifetime\s+warranty|\d+\s*(?:days?|months?|years?|hours?|hrs?|h|d|m|y)\s*(?:full\s+)?warranty|warranty\s*(?:for\s*)?\d+\s*(?:days?|months?|years?|hours?|hrs?|h|d|m|y))\b/i;
  const lineMatch = description.match(WARRANTY_LINE_RE);
  if (lineMatch) {
    const val = lineMatch[1].replace(/[\s.,;]+$/, "").trim();
    if (val) return val;
  }
  const titleDur = name.match(durRe);
  if (titleDur) return titleDur[1].trim();
  if (/\bFW\b/.test(name)) return "Full Warranty";
  if (/\b(?:no\s+warranty|without\s+warranty)\b/i.test(name)) return "No Warranty";
  const descDur = description.match(durRe);
  if (descDur) return descDur[1].trim();
  if (/\b(?:no\s+warranty|without\s+warranty)\b/i.test(description)) return "No Warranty";
  return "";
}
function cleanDescriptionForDisplay(description, hasTopWarranty) {
  if (!description) return "";
  let cleaned = description.trim();
  if (hasTopWarranty) {
    cleaned = cleaned.replace(
      /(?:^|\n)[^\n]{0,10}?(?:warranty(?:\s*hold)?|bảo\s*hành|гарантия)\s*[:\-][^\n]*/gi,
      ""
    );
  }
  return cleaned.replace(/\n{3,}/g, "\n\n").trim();
}
var DOCS_URL_RE = /\/(swagger|docs|redoc|api-docs|documentation|wiki|readme|guide|help)(\/|$|\?)/i;
var IGNORE_HOST_RE = /(^|\.)(t\.me|telegram\.me|telegram\.org|youtube\.com|youtu\.be|facebook\.com|instagram\.com|tiktok\.com)$/i;
function isDocsOrSocialUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (IGNORE_HOST_RE.test(u.hostname) || /(?:^|\.)python\.org$/i.test(u.hostname)) return true;
    return DOCS_URL_RE.test(u.pathname) || /\/api-test(?:\/|$)/i.test(u.pathname);
  } catch {
    return false;
  }
}
function cleanShopName(raw) {
  const s = raw.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").replace(/\s*[-–—|·•]+\s*(account|social|bot|official|shop|store).*$/i, "").replace(/\s+/g, " ").trim();
  return s.slice(0, 32) || raw.trim().slice(0, 32);
}
function extractForwardName(msg) {
  if (!msg) return "";
  const fo = msg.forward_origin;
  if (fo) {
    if (fo.sender_user) {
      const full = [fo.sender_user.first_name, fo.sender_user.last_name].filter(Boolean).join(" ").trim();
      if (full) return cleanShopName(full);
      if (fo.sender_user.username) return cleanShopName(fo.sender_user.username);
    }
    if (fo.chat?.title) return cleanShopName(fo.chat.title);
    if (fo.sender_chat?.title) return cleanShopName(fo.sender_chat.title);
    if (fo.sender_user_name) return cleanShopName(fo.sender_user_name);
  }
  if (msg.forward_from) {
    const full = [msg.forward_from.first_name, msg.forward_from.last_name].filter(Boolean).join(" ").trim();
    if (full) return cleanShopName(full);
    if (msg.forward_from.username) return cleanShopName(msg.forward_from.username);
  }
  if (msg.forward_from_chat?.title) return cleanShopName(msg.forward_from_chat.title);
  if (msg.forward_sender_name) return cleanShopName(msg.forward_sender_name);
  return "";
}
function isForwardedMessage(msg) {
  return Boolean(
    msg.forward_origin || msg.forward_from || msg.forward_from_chat || msg.forward_sender_name
  );
}
function extractAllTextWithLinks(msg) {
  const base = (msg.text || msg.caption || "").trim();
  const entities = [...msg.entities || [], ...msg.caption_entities || []];
  const hiddenUrls = [];
  for (const e of entities) {
    if (e.url && !base.includes(e.url)) hiddenUrls.push(e.url);
  }
  return hiddenUrls.length ? `${base}
${hiddenUrls.join("\n")}` : base;
}
function isLikelySupplierForward(msg) {
  if (!isForwardedMessage(msg)) return false;
  const text = extractAllTextWithLinks(msg);
  if (text.length < 12) return false;
  if (/\b(psk_|tgb_|gord_|zetocnik_|tox_shop_)[A-Za-z0-9_\-•*]{6,}/i.test(text)) return true;
  const hasApiWord = /\b(api[\s_-]?key|api[\s_-]?link|api[\s_-]?token|api[\s_-]?url|swagger|openapi|bearer|x-api-key|endpoint)\b/i.test(text);
  const hasUrlOrPath = /https?:\/\/[^\s]+|GET\s+\/[a-z0-9_/-]+/i.test(text);
  return hasApiWord && hasUrlOrPath;
}
function extractUrls(text) {
  const matches = text.match(/https?:\/\/[^\s<>"'`)\]}]+/g) || [];
  const clean = matches.map((u) => u.replace(/[),.;:!\]}>]+$/, ""));
  return [...new Set(clean)];
}
function extractProductsPathFromText(text) {
  const getMatches = [...text.matchAll(/\bGET\s+(\/[A-Za-z0-9_\-./]+)/gi)].map((m) => m[1]);
  const preferredGet = getMatches.find(
    (p) => /(product|item|service|catalog|stock|good|package|plan|list)/i.test(p)
  );
  if (preferredGet) return preferredGet;
  if (getMatches.length) return getMatches[0];
  const pathMatch = text.match(
    /(?:^|[\s`"'(-])(\/(?:api\/)?(?:v\d+\/)?[A-Za-z0-9_\-/]*(?:products|items|services|catalog|goods|packages|list)[A-Za-z0-9_\-/]*)/i
  );
  return pathMatch ? pathMatch[1] : null;
}
function extractApiKeyFromText(text, urls) {
  const known = text.match(/\b((?:psk|tgb|gord|zetocnik|tox_shop|sk|pk|ak|api|key|tok)_[A-Za-z0-9_\-•*]{8,200})/i);
  if (known) return known[1];
  let stripped = text;
  for (const u of urls) stripped = stripped.split(u).join(" ");
  stripped = stripped.replace(/\b(?:GET|POST|PUT|DELETE)\s+\/[A-Za-z0-9_\-./]+/gi, " ");
  const labeled = stripped.match(
    /(?:your\s+)?(?:api[\s_-]?key|api[\s_-]?token|access[\s_-]?token|auth[\s_-]?token|secret[\s_-]?key|bearer|token|key)\s*(?:is)?\s*[:=\n]+\s*["'`]?([A-Za-z0-9_\-.:•*]{10,240})["'`]?/i
  );
  if (labeled && !/^(https?|true|false|null|none|your|tap|copy|full|list)$/i.test(labeled[1])) {
    return labeled[1];
  }
  const tokens = stripped.match(/\b[A-Za-z0-9_\-]{20,240}\b/g) || [];
  const goodToken = tokens.find((t) => /[0-9]/.test(t) && /[a-zA-Z]/.test(t));
  if (goodToken) return goodToken;
  const hexToken = tokens.find((t) => /^[a-f0-9]{24,}$/i.test(t));
  return hexToken || "";
}
function hostDisplayName(urlStr) {
  try {
    const u = new URL(urlStr);
    const h = u.hostname.replace(/^(www|api)\./i, "").split(".")[0] || "Supplier";
    return h.charAt(0).toUpperCase() + h.slice(1);
  } catch {
    return "Supplier";
  }
}
function parseSupplierInput(raw, forwardName = "") {
  const text = raw.trim();
  if (!text) return null;
  if (text.includes("|") && !text.includes("\n")) {
    const parts = text.split("|").map((s) => s.trim());
    if (parts.length >= 2 && parts[1].startsWith("http")) {
      return {
        name: parts[0] || forwardName || hostDisplayName(parts[1]),
        baseUrl: parts[1],
        apiKey: parts[2] || "",
        authHeader: "AUTO"
      };
    }
  }
  const urls = extractUrls(text);
  const nonSocialUrls = urls.filter((u) => {
    try {
      return !IGNORE_HOST_RE.test(new URL(u).hostname);
    } catch {
      return false;
    }
  });
  const docsUrl = nonSocialUrls.find((u) => isDocsOrSocialUrl(u));
  const apiUrl = nonSocialUrls.find((u) => !isDocsOrSocialUrl(u));
  const relPath = extractProductsPathFromText(text);
  const apiKey = extractApiKeyFromText(text, urls);
  if (/^psk_/i.test(apiKey)) {
    let baseUrl = "https://api.prodseller.com/v1/products";
    if (apiUrl) {
      try {
        const u = new URL(apiUrl);
        baseUrl = u.pathname && u.pathname !== "/" ? apiUrl : `${u.origin}/v1/products`;
      } catch {
      }
    } else if (docsUrl && relPath) {
      try {
        baseUrl = `${new URL(docsUrl).origin}${relPath}`;
      } catch {
      }
    }
    return {
      name: forwardName || "ProdSeller",
      baseUrl,
      apiKey,
      authHeader: "X-API-Key",
      docsUrl
    };
  }
  if (/^tgb_/i.test(apiKey)) {
    let baseUrl = "https://canboso.com/api/v2/telegram-buyer/products";
    const refUrl = apiUrl || docsUrl;
    if (refUrl) {
      try {
        const u = new URL(refUrl);
        if (relPath) {
          baseUrl = `${u.origin}${relPath}`;
        } else if (apiUrl && u.pathname && u.pathname !== "/") {
          baseUrl = apiUrl;
        } else {
          baseUrl = `${u.origin}/api/v2/telegram-buyer/products`;
        }
      } catch {
      }
    }
    return {
      name: forwardName || "Canboso",
      baseUrl,
      apiKey,
      authHeader: "QUERY:key",
      docsUrl
    };
  }
  const primaryUrl = apiUrl || docsUrl;
  if (primaryUrl) {
    let finalUrl = primaryUrl;
    let authHeader = "AUTO";
    try {
      const u = new URL(primaryUrl);
      if (isDocsOrSocialUrl(primaryUrl)) {
        const verDocs = u.pathname.match(/^(\/api\/v\d+)\/(?:docs|swagger|redoc)/i);
        if (u.hostname.includes("toolorax.shop") || /^tox_shop_/i.test(apiKey)) {
          finalUrl = `${u.origin}/shop-api/v1/products`;
          authHeader = "Bearer";
        } else if (verDocs) {
          finalUrl = `${u.origin}${verDocs[1]}/products`;
        } else {
          finalUrl = relPath ? `${u.origin}${relPath}` : `${u.origin}/api/v1/products`;
        }
      } else if ((u.pathname === "/" || !u.pathname) && relPath) {
        finalUrl = `${u.origin}${relPath}`;
      }
      if (/^(?:gord|zetocnik)_/i.test(apiKey) || u.hostname.includes("bot-production-7e1c.up.railway.app")) {
        if (authHeader === "AUTO") authHeader = "x-api-key";
      }
      if (u.hostname.includes("prodseller.com")) {
        if (u.pathname === "/" || !u.pathname) finalUrl = `${u.origin}/v1/products`;
        authHeader = "X-API-Key";
      } else if (u.hostname.includes("canboso.com")) {
        if (u.pathname === "/" || !u.pathname || isDocsOrSocialUrl(primaryUrl)) {
          finalUrl = `${u.origin}/api/v2/telegram-buyer/products`;
        }
        authHeader = "QUERY:key";
      }
    } catch {
    }
    return {
      name: forwardName || hostDisplayName(primaryUrl),
      baseUrl: finalUrl,
      apiKey,
      authHeader,
      docsUrl
    };
  }
  return null;
}
async function aiParseSupplierMessage(env, rawText, forwardName) {
  if (!env.AI) return null;
  try {
    const res = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [
        {
          role: "system",
          content: 'Extract supplier API connection info from a forwarded Telegram message. Return ONLY valid JSON with keys: name, base_url, products_path, api_key, auth_hint (auth_hint one of: "AUTO", "X-API-Key", "Bearer", "QUERY:key", "QUERY:api_key", "POST_SMM"). Never put a /swagger or /docs URL as base_url if a real products endpoint path is listed; combine origin + products_path into base_url. If no URL is found, return {}.'
        },
        { role: "user", content: rawText.slice(0, 2e3) }
      ],
      max_tokens: 220
    });
    const out = (res?.response || "").trim();
    const jsonMatch = out.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const obj = JSON.parse(jsonMatch[0]);
    let baseUrl = (obj.base_url || "").trim();
    const pPath = (obj.products_path || "").trim();
    if (!baseUrl.startsWith("http")) return null;
    if (pPath && pPath.startsWith("/") && isDocsOrSocialUrl(baseUrl)) {
      baseUrl = `${new URL(baseUrl).origin}${pPath}`;
    }
    return {
      name: forwardName || (obj.name || "").trim() || hostDisplayName(baseUrl),
      baseUrl,
      apiKey: (obj.api_key || "").trim(),
      authHeader: (obj.auth_hint || "AUTO").trim()
    };
  } catch {
    return null;
  }
}
async function parseSupplierInputSmart(env, msg) {
  const fullText = extractAllTextWithLinks(msg);
  const forwardName = extractForwardName(msg);
  const direct = parseSupplierInput(fullText, forwardName);
  if (direct && direct.baseUrl) return direct;
  return await aiParseSupplierMessage(env, fullText, forwardName);
}
async function discoverFromSwagger(origin, docsUrl) {
  const specCandidates = [];
  if (docsUrl) {
    const trimmed = docsUrl.replace(/\/+$/, "");
    if (/\/docs$/i.test(trimmed)) {
      specCandidates.push(trimmed.replace(/\/docs$/i, "/openapi.json"));
    }
    specCandidates.push(
      `${trimmed}/swagger-ui-init.js`,
      `${trimmed}-json`,
      `${trimmed}.json`
    );
  }
  specCandidates.push(
    `${origin}/api/swagger/swagger-ui-init.js`,
    `${origin}/swagger.json`,
    `${origin}/openapi.json`,
    `${origin}/api/openapi.json`,
    `${origin}/api/swagger.json`,
    `${origin}/v3/api-docs`
  );
  for (const specUrl of [...new Set(specCandidates)].slice(0, 5)) {
    try {
      const res = await fetch(specUrl, {
        headers: { Accept: "application/json, text/javascript, */*", "User-Agent": "TM-Tech-Bot/2.0" },
        signal: AbortSignal.timeout(6e3)
      });
      if (!res.ok) continue;
      const body = await res.text();
      if (!body || body.length < 30) continue;
      const pathMatches = [
        ...body.matchAll(/"(\/[A-Za-z0-9_\-./]*(?:product|item|service|catalog|good|stock)[A-Za-z0-9_\-./]*)"\s*:\s*\{/gi)
      ].map((m) => m[1]);
      const chosen = pathMatches.find((p) => !p.includes("{")) || pathMatches[0];
      if (!chosen) continue;
      let authHeader;
      const idx = body.indexOf(`"${chosen}"`);
      const snippet = idx >= 0 ? body.slice(idx, idx + 900) : "";
      const qParam = snippet.match(/"in"\s*:\s*"query"[\s\S]{0,120}"name"\s*:\s*"([^"]+)"/i);
      const hParam = snippet.match(/"in"\s*:\s*"header"[\s\S]{0,120}"name"\s*:\s*"([^"]+)"/i);
      const rootSec = body.match(/"type"\s*:\s*"apiKey"[\s\S]{0,120}"in"\s*:\s*"header"[\s\S]{0,120}"name"\s*:\s*"([^"]+)"/i);
      if (qParam) authHeader = `QUERY:${qParam[1]}`;
      else if (hParam) authHeader = hParam[1];
      else if (rootSec) authHeader = rootSec[1];
      return { url: `${origin}${chosen}`, authHeader };
    } catch {
    }
  }
  return null;
}
function flattenItem(item) {
  const flat = { ...item };
  for (const [k, v] of Object.entries(item)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const [sk, sv] of Object.entries(v)) {
        if (sv === null || typeof sv !== "object") {
          flat[`${k}_${sk}`] = sv;
        }
      }
    }
  }
  return flat;
}
function pickStr(obj, keys) {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return "";
}
function pickNum(obj, keys, fallback) {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string") {
      const n = Number(v.replace(/[^0-9.-]/g, ""));
      if (Number.isFinite(n)) return n;
    }
  }
  return fallback;
}
function extractItems(payload) {
  if (Array.isArray(payload)) {
    return payload.filter((x) => Boolean(x && typeof x === "object"));
  }
  if (payload && typeof payload === "object") {
    const obj = payload;
    if (Array.isArray(obj.categories)) {
      const merged = [];
      for (const cat of obj.categories) {
        if (cat && typeof cat === "object") {
          const cObj = cat;
          const catName = pickStr(cObj, ["name", "title", "category"]);
          const nested = extractItems(cObj.products || cObj.items || cObj.services || cObj.list);
          for (const item of nested) {
            merged.push({ ...item, _parent_category: catName });
          }
        }
      }
      if (merged.length) return merged;
    }
    for (const k of ["products", "data", "items", "services", "results", "result", "list", "catalog", "goods"]) {
      const v = obj[k];
      if (Array.isArray(v)) {
        return v.filter((x) => Boolean(x && typeof x === "object"));
      }
      if (v && typeof v === "object") {
        const nested = extractItems(v);
        if (nested.length) return nested;
      }
    }
  }
  return [];
}
function detectRootCurrency(payload) {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const o = payload;
    return pickStr(o, ["walletCurrency", "currency", "currency_code"]).toUpperCase();
  }
  return "";
}
function convertToUsdOrMmk(rawPrice, currency, fxRate, profitMmk) {
  const cur = currency.toUpperCase();
  if (cur === "MMK" || cur === "KYAT" || cur === "KS") {
    const costMmk2 = Math.round(rawPrice);
    const sellPrice = Math.max(1e3, Math.ceil((costMmk2 + profitMmk) / 1e3) * 1e3);
    return { costMmk: costMmk2, sellPrice, usdRef: null };
  }
  let usd = null;
  if (cur === "USD" || cur === "USDT" || cur === "$") {
    usd = rawPrice;
  } else if (cur === "VND") {
    usd = Number((rawPrice / 25500).toFixed(4));
  } else if (cur === "RUB") {
    usd = Number((rawPrice / 95).toFixed(4));
  } else if (cur === "THB") {
    usd = Number((rawPrice / 34).toFixed(4));
  } else if (rawPrice > 0) {
    usd = rawPrice;
  }
  if (usd !== null) {
    return {
      costMmk: Math.round(usd * fxRate),
      sellPrice: calcMmkPrice(usd, fxRate, profitMmk),
      usdRef: usd
    };
  }
  const costMmk = Math.round(rawPrice);
  return {
    costMmk,
    sellPrice: Math.max(1e3, Math.ceil((costMmk + profitMmk) / 1e3) * 1e3),
    usdRef: null
  };
}
function buildAuthAttempts(baseUrl, apiKey, authHint) {
  const baseHeaders = {
    Accept: "application/json",
    "User-Agent": "TM-Tech-Bot/2.0"
  };
  if (!apiKey) {
    return [{ url: baseUrl, headers: baseHeaders, authTag: "NONE" }];
  }
  const sep = baseUrl.includes("?") ? "&" : "?";
  const all = [];
  const pushUnique = (att) => {
    if (!all.some((x) => x.authTag === att.authTag)) all.push(att);
  };
  if (authHint.startsWith("QUERY:")) {
    const qk = authHint.slice(6) || "key";
    pushUnique({
      url: `${baseUrl}${sep}${qk}=${encodeURIComponent(apiKey)}`,
      headers: baseHeaders,
      authTag: `QUERY:${qk}`
    });
  } else if (authHint === "Bearer") {
    pushUnique({
      url: baseUrl,
      headers: { ...baseHeaders, Authorization: `Bearer ${apiKey}` },
      authTag: "Bearer"
    });
  } else if (authHint === "POST_SMM") {
    pushUnique({
      url: baseUrl,
      method: "POST",
      headers: { ...baseHeaders, "Content-Type": "application/x-www-form-urlencoded" },
      body: `key=${encodeURIComponent(apiKey)}&action=services`,
      authTag: "POST_SMM"
    });
  } else if (authHint && authHint !== "AUTO" && authHint !== "NONE") {
    pushUnique({
      url: baseUrl,
      headers: { ...baseHeaders, [authHint]: apiKey },
      authTag: authHint
    });
  }
  pushUnique({ url: baseUrl, headers: { ...baseHeaders, "X-API-Key": apiKey }, authTag: "X-API-Key" });
  pushUnique({
    url: baseUrl,
    headers: { ...baseHeaders, Authorization: `Bearer ${apiKey}` },
    authTag: "Bearer"
  });
  pushUnique({
    url: `${baseUrl}${sep}key=${encodeURIComponent(apiKey)}`,
    headers: baseHeaders,
    authTag: "QUERY:key"
  });
  pushUnique({
    url: `${baseUrl}${sep}api_key=${encodeURIComponent(apiKey)}`,
    headers: baseHeaders,
    authTag: "QUERY:api_key"
  });
  pushUnique({
    url: `${baseUrl}${sep}token=${encodeURIComponent(apiKey)}`,
    headers: baseHeaders,
    authTag: "QUERY:token"
  });
  pushUnique({
    url: baseUrl,
    method: "POST",
    headers: { ...baseHeaders, "Content-Type": "application/x-www-form-urlencoded" },
    body: `key=${encodeURIComponent(apiKey)}&action=services`,
    authTag: "POST_SMM"
  });
  return all;
}
async function tryFetchJsonFromUrl(baseUrl, apiKey, authHint, budget, maxAttempts = 4) {
  const attempts = buildAuthAttempts(baseUrl, apiKey, authHint).slice(0, maxAttempts);
  let lastErr = "fetch_failed";
  for (const att of attempts) {
    if (budget.left <= 0) {
      return { ok: false, error: lastErr || "request_limit_reached" };
    }
    budget.left--;
    try {
      const res = await fetch(att.url, {
        method: att.method || "GET",
        headers: att.headers,
        body: att.body,
        signal: AbortSignal.timeout(8e3)
      });
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      const rawBody = await res.text();
      const trimmed = rawBody.trim();
      if (!res.ok) {
        let apiMsg = "";
        if (trimmed.startsWith("{")) {
          try {
            const errObj = JSON.parse(trimmed);
            apiMsg = String(errObj.message || errObj.error || "");
          } catch {
          }
        }
        lastErr = apiMsg ? `HTTP ${res.status}: ${apiMsg}` : `HTTP ${res.status}`;
        continue;
      }
      if (ct.includes("text/html") || trimmed.startsWith("<")) {
        lastErr = "HTML page (not JSON API)";
        break;
      }
      const parsed = JSON.parse(trimmed);
      const items = extractItems(parsed);
      if (items.length > 0) {
        return { ok: true, data: parsed, resolvedAuth: att.authTag };
      }
      if (parsed && typeof parsed === "object" && (parsed.success === true || Array.isArray(parsed.products) || Array.isArray(parsed.data))) {
        return { ok: true, data: parsed, resolvedAuth: att.authTag };
      }
      lastErr = parsed && typeof parsed === "object" && String(parsed.message || parsed.error || "") || "JSON \u1011\u1032 Product \u1019\u1010\u103D\u1031\u1037\u1015\u102B";
    } catch (err) {
      lastErr = err instanceof Error ? err.message : "network_error";
    }
  }
  return { ok: false, error: String(lastErr) };
}
async function fetchSupplierJson(source, docsUrl) {
  const budget = { left: 14 };
  const urlsToTry = [];
  const addUrl = (u) => {
    if (u && !urlsToTry.includes(u)) urlsToTry.push(u);
  };
  let origin = "";
  try {
    origin = new URL(source.base_url).origin;
  } catch {
  }
  if (!isDocsOrSocialUrl(source.base_url)) {
    addUrl(source.base_url);
  }
  if (source.base_url.includes("api.prodseller.com")) {
    addUrl("https://prodseller.com/v1/products");
  } else if (source.base_url.includes("prodseller.com")) {
    addUrl("https://api.prodseller.com/v1/products");
  } else if (source.base_url.includes("canboso.com") || /^tgb_/i.test(source.api_key)) {
    addUrl(`${origin || "https://canboso.com"}/api/v2/telegram-buyer/products`);
  } else if (source.base_url.includes("toolorax.shop") || /^tox_shop_/i.test(source.api_key)) {
    addUrl(`${origin || "https://toolorax.shop"}/shop-api/v1/products`);
  } else if (/^(?:gord|zetocnik)_/i.test(source.api_key) || source.base_url.includes("bot-production-7e1c.up.railway.app") || docsUrl && /\/api\/v2\b/i.test(docsUrl) || /\/api\/v2\b/i.test(source.base_url)) {
    if (origin) urlsToTry.unshift(`${origin}/api/v2/products`);
  }
  if (/[•*]{3,}/.test(source.api_key || "")) {
    return {
      ok: false,
      error: "API Key \u1000 \u1021\u1005\u1000\u103A (\u2022\u2022\u2022\u2022) \u1014\u1032\u1037 \u1016\u102F\u1036\u1038\u1011\u102C\u1038\u1010\u1032\u1037 Key \u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u1010\u101A\u103A \u2014 Supplier Bot \u1011\u1032\u1019\u103E\u102C Reissue API key \u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 Key \u1021\u1015\u103C\u100A\u1037\u103A\u1021\u1005\u102F\u1036 \u1015\u103C\u1014\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B"
    };
  }
  const authHint = source.auth_header || "AUTO";
  let lastErr = "fetch_failed";
  for (const u of urlsToTry) {
    const r = await tryFetchJsonFromUrl(u, source.api_key, authHint, budget, 4);
    if (r.ok) return { ok: true, data: r.data, resolvedUrl: u, resolvedAuth: r.resolvedAuth };
    lastErr = r.error || lastErr;
  }
  if (origin && budget.left >= 4) {
    budget.left -= 2;
    const discovered = await discoverFromSwagger(
      origin,
      docsUrl || (isDocsOrSocialUrl(source.base_url) ? source.base_url : void 0)
    );
    if (discovered && !urlsToTry.includes(discovered.url)) {
      const r = await tryFetchJsonFromUrl(
        discovered.url,
        source.api_key,
        discovered.authHeader || authHint,
        budget,
        2
      );
      if (r.ok) {
        return {
          ok: true,
          data: r.data,
          resolvedUrl: discovered.url,
          resolvedAuth: r.resolvedAuth
        };
      }
      lastErr = r.error || lastErr;
    }
    const commonPaths = [
      "/v1/products",
      "/api/v1/products",
      "/api/v2/products",
      "/shop-api/v1/products",
      "/api/products",
      "/api/v2/telegram-buyer/products"
    ];
    for (const p of commonPaths) {
      if (budget.left <= 0) break;
      const cand = `${origin}${p}`;
      if (urlsToTry.includes(cand)) continue;
      const r = await tryFetchJsonFromUrl(cand, source.api_key, authHint, budget, 2);
      if (r.ok) return { ok: true, data: r.data, resolvedUrl: cand, resolvedAuth: r.resolvedAuth };
      lastErr = r.error || lastErr;
    }
  }
  return { ok: false, error: `${lastErr} (${urlsToTry[0] || source.base_url})` };
}
async function syncSupplierSource(env, source, docsUrl) {
  const fetched = await fetchSupplierJson(source, docsUrl);
  if (!fetched.ok) {
    return { ok: false, total: 0, created: 0, updated: 0, skipped: 0, error: fetched.error };
  }
  const rootCurrency = detectRootCurrency(fetched.data);
  const items = extractItems(fetched.data).map(flattenItem);
  if (!items.length) {
    return { ok: false, total: 0, created: 0, updated: 0, skipped: 0, error: "API \u1001\u103B\u102D\u1010\u103A\u1019\u102D\u1015\u1031\u1019\u101A\u1037\u103A Product 0 \u1001\u102F\u1015\u1032 \u101B\u103E\u102D\u1014\u1031\u1015\u102B\u1010\u101A\u103A" };
  }
  const existing = await env.DB.prepare("SELECT * FROM bot_products WHERE source_id = ?").bind(source.id).all();
  const existingMap = /* @__PURE__ */ new Map();
  const existingNameMap = /* @__PURE__ */ new Map();
  for (const row of existing.results) {
    if (row.external_id) existingMap.set(row.external_id, row);
    existingNameMap.set(row.name.trim().toLowerCase(), row);
  }
  const now = nowSec();
  let created = 0;
  let updated = 0;
  let skipped = 0;
  const stmts = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const extId = pickStr(it, ["productId", "id", "product_id", "service", "sku", "code", "slug"]) || `item_${i + 1}`;
    const name = pickStr(it, ["name", "title", "productName", "product_name", "service_name", "label"]);
    if (!name) continue;
    const rawPrice = pickNum(
      it,
      ["price_amount", "price", "unitPrice", "price_usd", "priceUsd", "rate", "amount", "cost", "unit_price"],
      0
    );
    const itemCurrency = pickStr(it, ["price_currency", "currency", "currency_code"]) || rootCurrency;
    const { costMmk, sellPrice, usdRef } = convertToUsdOrMmk(
      rawPrice,
      itemCurrency,
      source.fx_rate,
      source.profit_mmk
    );
    const statusStr = pickStr(it, ["status", "availability_status", "stock_status"]).toLowerCase();
    const boolOut = it.in_stock === false || it.inStock === false || it.available === false || it.availability_available === false || it.out_of_stock === true || it.outOfStock === true || ["out_of_stock", "out-of-stock", "sold_out", "soldout", "unavailable", "inactive", "disabled"].includes(statusStr);
    const stock = boolOut ? 0 : Math.max(
      0,
      Math.floor(
        pickNum(
          it,
          ["availability_available", "availableStock", "stockCount", "stock", "qty", "quantity", "available", "count", "remaining"],
          99
        )
      )
    );
    const rawCat = pickStr(it, ["_parent_category", "category_name", "category", "group", "brand"]);
    const category = detectBrandCategory(name, rawCat);
    const description = pickStr(it, ["description", "desc", "details", "short_description", "info"]);
    const usageGuide = pickStr(it, ["usage_guide", "instructions", "guide", "how_to_use", "note", "tutorial"]);
    const warranty = extractSupplierWarranty(it, name, description);
    const normName = name.trim().toLowerCase();
    const prev = existingMap.get(extId) || existingNameMap.get(normName);
    if (prev) {
      if (prev.external_id) existingMap.delete(prev.external_id);
      existingNameMap.delete(prev.name.trim().toLowerCase());
    }
    const isActive = !prev || prev.active === -1 ? -1 : stock > 0 && rawPrice > 0 ? 1 : 0;
    const finalDesc = description;
    if (!prev) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO bot_products
            (source_id, external_id, category, name, price, cost_mmk, source_price_usd, stock, warranty, description, usage_guide, delivery_type, active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'dropship', ?, ?, ?)`
        ).bind(
          source.id,
          extId,
          category,
          name,
          sellPrice,
          costMmk,
          usdRef,
          stock,
          warranty,
          description,
          usageGuide,
          isActive,
          now,
          now
        )
      );
      created++;
    } else {
      const changed = prev.name !== name || prev.category !== category || prev.price !== sellPrice || prev.cost_mmk !== costMmk || prev.stock !== stock || prev.active !== isActive || prev.warranty !== warranty || prev.description !== finalDesc || prev.usage_guide !== usageGuide || prev.external_id !== extId;
      if (!changed) {
        skipped++;
        continue;
      }
      stmts.push(
        env.DB.prepare(
          `UPDATE bot_products
           SET external_id = ?, category = ?, name = ?, price = ?, cost_mmk = ?, source_price_usd = ?, stock = ?, active = ?, warranty = ?, description = ?, usage_guide = ?, updated_at = ?
           WHERE id = ?`
        ).bind(
          extId,
          category,
          name,
          sellPrice,
          costMmk,
          usdRef,
          stock,
          isActive,
          warranty,
          finalDesc,
          usageGuide,
          now,
          prev.id
        )
      );
      updated++;
    }
  }
  for (const gone of existingMap.values()) {
    if (gone.active === 1 || gone.active !== -1 && gone.stock > 0) {
      stmts.push(
        env.DB.prepare("UPDATE bot_products SET stock = 0, active = CASE WHEN active = -1 THEN -1 ELSE 0 END, updated_at = ? WHERE id = ?").bind(
          now,
          gone.id
        )
      );
      updated++;
    }
  }
  for (let i = 0; i < stmts.length; i += 50) {
    await env.DB.batch(stmts.slice(i, i + 50));
  }
  const nextBaseUrl = fetched.resolvedUrl || source.base_url;
  const nextAuth = fetched.resolvedAuth || source.auth_header;
  const metaChanged = nextBaseUrl !== source.base_url || nextAuth !== source.auth_header || !source.last_synced_at || now - source.last_synced_at >= 3600;
  if (stmts.length > 0 || metaChanged) {
    await env.DB.prepare(
      "UPDATE bot_sources SET last_synced_at = ?, base_url = ?, auth_header = ? WHERE id = ?"
    ).bind(now, nextBaseUrl, nextAuth, source.id).run();
  }
  if (created > 0 || updated > 0) {
    await dedupeSourcesAndProducts(env);
  }
  return { ok: true, total: items.length, created, updated, skipped };
}
async function repriceAllByFx(env, fxRate, profitMmk) {
  const rows = await env.DB.prepare(
    "SELECT id, source_price_usd, price, cost_mmk FROM bot_products WHERE source_price_usd IS NOT NULL AND source_price_usd > 0"
  ).all();
  const now = nowSec();
  const stmts = [];
  for (const r of rows.results) {
    const costMmk = Math.round(r.source_price_usd * fxRate);
    const price = calcMmkPrice(r.source_price_usd, fxRate, profitMmk);
    if (r.price === price && r.cost_mmk === costMmk) continue;
    stmts.push(
      env.DB.prepare(
        "UPDATE bot_products SET price = ?, cost_mmk = ?, updated_at = ? WHERE id = ?"
      ).bind(price, costMmk, now, r.id)
    );
  }
  for (let i = 0; i < stmts.length; i += 50) {
    await env.DB.batch(stmts.slice(i, i + 50));
  }
  await env.DB.prepare("UPDATE bot_sources SET fx_rate = ?, profit_mmk = ?").bind(fxRate, profitMmk).run();
  return stmts.length;
}
var SUP_FAIL_CACHE_BASE = "https://tmtech-cache.internal/sup-fail/";
var supFailCounts = /* @__PURE__ */ new Map();
async function getSupFailCount(sourceId) {
  const mem = supFailCounts.get(sourceId);
  if (typeof mem === "number") return mem;
  try {
    const cache = caches.default;
    if (!cache) return 0;
    const hit = await cache.match(new Request(SUP_FAIL_CACHE_BASE + String(sourceId)));
    if (hit) {
      const n = Number(await hit.text()) || 0;
      supFailCounts.set(sourceId, n);
      return n;
    }
  } catch {
  }
  return 0;
}
async function setSupFailCount(sourceId, count) {
  supFailCounts.set(sourceId, count);
  try {
    const cache = caches.default;
    if (!cache) return;
    const key = new Request(SUP_FAIL_CACHE_BASE + String(sourceId));
    if (count <= 0) {
      await cache.delete(key);
    } else {
      await cache.put(
        key,
        new Response(String(count), { headers: { "cache-control": "max-age=86400" } })
      );
    }
  } catch {
  }
}
async function syncAllActiveSuppliers(env) {
  const sources = await env.DB.prepare("SELECT * FROM bot_sources WHERE active = 1").all();
  const adminId = Number(env.ADMIN_TELEGRAM_ID || 0);
  for (const s of sources.results) {
    let ok = false;
    let lastErr = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await syncSupplierSource(env, s);
        ok = true;
        break;
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err);
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 1e3 * (attempt + 1)));
        }
      }
    }
    const prev = await getSupFailCount(s.id);
    if (ok) {
      if (prev >= 3 && adminId) {
        await sendMessage(
          env,
          adminId,
          `\u2705 <b>Supplier Recovered</b>
<b>${escHtml(s.name)}</b> \u1015\u103C\u1014\u103A\u101C\u100A\u103A\u1001\u103B\u102D\u1010\u103A\u1006\u1000\u103A\u1015\u103C\u102E\u1038 Sync \u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u1015\u103C\u102E\u104B`
        );
      }
      if (prev > 0) await setSupFailCount(s.id, 0);
    } else {
      const next = prev + 1;
      await setSupFailCount(s.id, next);
      if (next === 1 && env.SUPPLIER_RETRY_WORKFLOW) {
        await env.SUPPLIER_RETRY_WORKFLOW.create({
          id: `sup-retry-${s.id}-${Math.floor(Date.now() / 18e5)}`,
          params: { sourceId: s.id, sourceName: s.name }
        }).catch(() => {
        });
      }
      if (next === 3 && adminId) {
        await sendMessage(
          env,
          adminId,
          `\u{1F6A8} <b>Supplier Down Alert (3-Strike)</b>
Supplier: <b>${escHtml(s.name)}</b>
Auto-Retry \u1043 \u1000\u103C\u102D\u1019\u103A\u1005\u102E \u1043 \u1000\u103C\u102D\u1019\u103A\u1006\u1000\u103A\u1010\u102D\u102F\u1000\u103A Sync \u1019\u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u104B
Error: <code>${escHtml(lastErr.slice(0, 180) || "Connection timeout")}</code>`
        );
      }
    }
  }
}
async function dedupeSourcesAndProducts(env) {
  const dupSources = await env.DB.prepare(
    `SELECT id FROM bot_sources
     WHERE api_key != '' AND id NOT IN (
       SELECT MAX(id) FROM bot_sources WHERE api_key != '' GROUP BY api_key
     )`
  ).all();
  for (const ds of dupSources.results) {
    await env.DB.prepare(
      "DELETE FROM bot_products WHERE source_id = ? AND id NOT IN (SELECT DISTINCT product_id FROM bot_orders)"
    ).bind(ds.id).run();
    await env.DB.prepare("UPDATE bot_products SET active = -1 WHERE source_id = ?").bind(ds.id).run();
    await env.DB.prepare("DELETE FROM bot_sources WHERE id = ?").bind(ds.id).run();
  }
  const allRows = await env.DB.prepare(
    "SELECT id, source_id, name, external_id, updated_at, active FROM bot_products ORDER BY id DESC"
  ).all();
  const bestByName = /* @__PURE__ */ new Map();
  const toRemove = [];
  for (const r of allRows.results) {
    const key = `${r.source_id ?? 0}::${r.name.trim().toLowerCase().replace(/\s+/g, " ")}`;
    const cur = bestByName.get(key);
    if (!cur) {
      bestByName.set(key, r);
      continue;
    }
    const rReal = Boolean(r.external_id && !r.external_id.startsWith("item_"));
    const cReal = Boolean(cur.external_id && !cur.external_id.startsWith("item_"));
    if (rReal && !cReal) {
      toRemove.push(cur.id);
      bestByName.set(key, r);
    } else {
      toRemove.push(r.id);
    }
  }
  if (toRemove.length) {
    const ordered = await env.DB.prepare("SELECT DISTINCT product_id FROM bot_orders").all();
    const orderedSet = new Set(ordered.results.map((x) => x.product_id));
    const stmts = [];
    for (const id of toRemove) {
      if (orderedSet.has(id)) {
        stmts.push(env.DB.prepare("UPDATE bot_products SET active = -1 WHERE id = ?").bind(id));
      } else {
        stmts.push(env.DB.prepare("DELETE FROM bot_products WHERE id = ?").bind(id));
      }
    }
    for (let i = 0; i < stmts.length; i += 50) {
      await env.DB.batch(stmts.slice(i, i + 50));
    }
  }
  return toRemove.length;
}
async function recategorizeAllProducts(env) {
  await dedupeSourcesAndProducts(env);
  const rows = await env.DB.prepare("SELECT id, name, category FROM bot_products").all();
  const now = nowSec();
  const stmts = [];
  for (const r of rows.results) {
    const nextCat = detectBrandCategory(r.name, r.category);
    if (nextCat !== r.category) {
      stmts.push(
        env.DB.prepare("UPDATE bot_products SET category = ?, updated_at = ? WHERE id = ?").bind(
          nextCat,
          now,
          r.id
        )
      );
    }
  }
  for (let i = 0; i < stmts.length; i += 50) {
    await env.DB.batch(stmts.slice(i, i + 50));
  }
  return stmts.length;
}

// src/supplier_workflow.ts
var SupplierRetryWorkflow = class extends WorkflowEntrypoint {
  async run(event, step) {
    const { sourceId, sourceName } = event.payload;
    const delays = [
      { label: "2m", duration: "2 minutes" },
      { label: "5m", duration: "5 minutes" },
      { label: "15m", duration: "15 minutes" }
    ];
    for (let i = 0; i < delays.length; i++) {
      const d = delays[i];
      await step.sleep(`wait-${d.label}`, d.duration);
      const ok = await step.do(`retry-sync-${d.label}`, async () => {
        const src = await this.env.DB.prepare(
          "SELECT * FROM bot_sources WHERE id = ? AND active = 1"
        ).bind(sourceId).first();
        if (!src) return true;
        try {
          await syncSupplierSource(this.env, src);
          return true;
        } catch {
          return false;
        }
      });
      if (ok) {
        await step.do("notify-recovered", async () => {
          const adminId = Number((this.env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim() || 0);
          if (adminId) {
            await sendMessage(
              this.env,
              adminId,
              `\u2705 <b>Workflow Auto-Recovered</b>
<b>${escHtml(sourceName)}</b> \u1000\u102D\u102F Durable Retry (${d.label}) \u1016\u103C\u1004\u1037\u103A \u1015\u103C\u1014\u103A\u101C\u100A\u103A\u1001\u103B\u102D\u1010\u103A\u1006\u1000\u103A Sync \u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u1015\u103C\u102E\u104B`
            );
          }
        });
        return { recovered: true, attempt: i + 1 };
      }
    }
    return { recovered: false };
  }
};

// src/stock_locker.ts
var StockLocker = class {
  ctx;
  initialized = false;
  constructor(ctx, _env) {
    this.ctx = ctx;
  }
  ensureSqlTable() {
    const sql = this.ctx.storage.sql;
    if (!sql) return null;
    if (!this.initialized) {
      sql.exec(
        "CREATE TABLE IF NOT EXISTS stock_lease (id INTEGER PRIMARY KEY CHECK (id = 1), holder TEXT NOT NULL, expires_at INTEGER NOT NULL)"
      );
      this.initialized = true;
    }
    return sql;
  }
  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();
    const body = await request.json().catch(() => ({}));
    const holder = String(body.holder || "").slice(0, 80);
    if (!holder) {
      return Response.json({ ok: false, error: "missing_holder" }, { status: 400 });
    }
    const sql = this.ensureSqlTable();
    if (url.pathname === "/acquire") {
      const ttlMs = Math.min(3e4, Math.max(2e3, Number(body.ttlMs) || 12e3));
      if (sql) {
        const rows = sql.exec("SELECT holder, expires_at FROM stock_lease WHERE id = 1").toArray();
        const cur2 = rows[0];
        if (cur2 && cur2.holder !== holder && Number(cur2.expires_at) > now) {
          return Response.json(
            { ok: false, retryMs: Math.min(500, Math.max(80, Number(cur2.expires_at) - now)) },
            { status: 409 }
          );
        }
        sql.exec(
          "INSERT OR REPLACE INTO stock_lease (id, holder, expires_at) VALUES (1, ?, ?)",
          holder,
          now + ttlMs
        );
        return Response.json({ ok: true });
      }
      const cur = await this.ctx.storage.get("lease");
      if (cur && cur.holder !== holder && cur.expiresAt > now) {
        return Response.json({ ok: false, retryMs: 120 }, { status: 409 });
      }
      await this.ctx.storage.put("lease", { holder, expiresAt: now + ttlMs });
      return Response.json({ ok: true });
    }
    if (url.pathname === "/release") {
      if (sql) {
        sql.exec("DELETE FROM stock_lease WHERE id = 1 AND holder = ?", holder);
      } else {
        const cur = await this.ctx.storage.get("lease");
        if (cur && cur.holder === holder) await this.ctx.storage.delete("lease");
      }
      return Response.json({ ok: true });
    }
    return new Response("Not Found", { status: 404 });
  }
};
async function withProductStockLock(env, productId, fn) {
  if (!env.STOCK_LOCKER) {
    return await fn();
  }
  const stub = env.STOCK_LOCKER.get(env.STOCK_LOCKER.idFromName(`prod-${productId}`));
  const holder = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  let acquired = false;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const res = await stub.fetch("https://stock-locker/acquire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holder, ttlMs: 12e3 })
      });
      if (res.ok) {
        acquired = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 120 + attempt * 60));
    } catch {
      break;
    }
  }
  try {
    return await fn();
  } finally {
    if (acquired) {
      await stub.fetch("https://stock-locker/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holder })
      }).catch(() => {
      });
    }
  }
}

// src/db.ts
var EDGE_PRODUCTS_KEY = "https://tmtech-edge-cache.internal/v1/active-products";
var EDGE_SETTINGS_KEY = "https://tmtech-edge-cache.internal/v1/settings";
var EDGE_TTL_SEC = 300;
var settingsCache = null;
var productsCache = null;
var didAutoDedupe = false;
var userCache = /* @__PURE__ */ new Map();
function getDefaultCache() {
  try {
    return caches.default ?? null;
  } catch {
    return null;
  }
}
async function readEdgeCache(keyUrl) {
  const c = getDefaultCache();
  if (!c) return null;
  try {
    const hit = await c.match(new Request(keyUrl));
    if (!hit) return null;
    return await hit.json();
  } catch {
    return null;
  }
}
async function writeEdgeCache(keyUrl, data, ttlSec = EDGE_TTL_SEC) {
  const c = getDefaultCache();
  if (!c) return;
  try {
    const res = new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": `public, max-age=${ttlSec}`
      }
    });
    await c.put(new Request(keyUrl), res);
  } catch {
  }
}
function purgeEdgeCache(keyUrl) {
  const c = getDefaultCache();
  if (!c) return;
  void c.delete(new Request(keyUrl)).catch(() => {
  });
}
function invalidateProductsCache() {
  productsCache = null;
  purgeEdgeCache(EDGE_PRODUCTS_KEY);
}
function invalidateUserCache(telegramId) {
  userCache.delete(telegramId);
}
async function getActiveProducts(env, forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && productsCache && productsCache.exp > now) {
    return productsCache.data;
  }
  if (!forceFresh) {
    const edgeHit = await readEdgeCache(EDGE_PRODUCTS_KEY);
    if (edgeHit && Array.isArray(edgeHit)) {
      productsCache = { data: edgeHit, exp: now + 6e4 };
      return edgeHit;
    }
  }
  if (!didAutoDedupe) {
    didAutoDedupe = true;
    try {
      await dedupeSourcesAndProducts(env);
    } catch {
    }
  }
  const rows = await env.DB.prepare(
    "SELECT * FROM bot_products WHERE active = 1 AND stock > 0 ORDER BY category ASC, price ASC"
  ).all();
  const seen = /* @__PURE__ */ new Set();
  const unique = [];
  for (const r of rows.results) {
    const k = r.name.trim().toLowerCase().replace(/\s+/g, " ");
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(r);
  }
  productsCache = { data: unique, exp: now + 6e4 };
  void writeEdgeCache(EDGE_PRODUCTS_KEY, unique, EDGE_TTL_SEC);
  return unique;
}
async function getUserFast(env, tgUser, forceWrite = false) {
  const nowMs = Date.now();
  if (!forceWrite) {
    const cached = userCache.get(tgUser.id);
    if (cached && cached.exp > nowMs) return cached.data;
  }
  const now = nowSec();
  let row = null;
  if (!forceWrite) {
    row = await env.DB.prepare("SELECT * FROM bot_users WHERE telegram_id = ?").bind(tgUser.id).first();
  }
  if (!row || forceWrite) {
    row = await env.DB.prepare(
      `INSERT INTO bot_users (telegram_id, username, first_name, balance, state, banned, created_at, updated_at)
       VALUES (?, ?, ?, 0, NULL, 0, ?, ?)
       ON CONFLICT(telegram_id) DO UPDATE SET
         username = excluded.username,
         first_name = excluded.first_name,
         updated_at = excluded.updated_at
       RETURNING *`
    ).bind(tgUser.id, tgUser.username ?? null, tgUser.first_name ?? null, now, now).first();
  }
  const finalUser = row ?? {
    telegram_id: tgUser.id,
    username: tgUser.username ?? null,
    first_name: tgUser.first_name ?? null,
    balance: 0,
    state: null,
    banned: 0,
    created_at: now,
    updated_at: now
  };
  userCache.set(tgUser.id, { data: finalUser, exp: nowMs + 15e3 });
  return finalUser;
}
function parseUserState(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
async function setUserState(env, telegramId, state) {
  const raw = state ? JSON.stringify(state) : null;
  await env.DB.prepare("UPDATE bot_users SET state = ?, updated_at = ? WHERE telegram_id = ?").bind(raw, nowSec(), telegramId).run();
  const cached = userCache.get(telegramId);
  if (cached) cached.data = { ...cached.data, state: raw };
}
function isRetryableD1Error(error) {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return [
    "Network connection lost.",
    "Replica disconnected from primary.",
    "transient issue on remote node",
    "reset because its code was updated",
    "cannot start a transaction within a transaction"
  ].some((needle) => msg.includes(needle));
}
async function withD1Retry(fn, maxAttempts = 3) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      attempt++;
      if (attempt >= maxAttempts || !isRetryableD1Error(err)) throw err;
      const baseMs = Math.min(800, 50 * 2 ** (attempt - 1));
      const jitterMs = Math.floor(Math.random() * baseMs);
      await new Promise((r) => setTimeout(r, baseMs + jitterMs));
    }
  }
}
async function setSettingsBatch(env, entries) {
  const pairs = Object.entries(entries);
  if (!pairs.length) return;
  const stmts = pairs.map(
    ([k, v]) => env.DB.prepare(
      "INSERT INTO bot_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(k, v)
  );
  await withD1Retry(() => env.DB.batch(stmts));
  if (settingsCache) {
    for (const [k, v] of pairs) settingsCache.data[k] = v;
  }
  purgeEdgeCache(EDGE_SETTINGS_KEY);
}
function getCurrentBusinessSlot(nowMs = Date.now()) {
  const shifted = new Date(nowMs + 6 * 3600 * 1e3);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const mins = shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
  const targetOnline = mins >= 510;
  const slotKey = `${y}-${m}-${d}:${targetOnline ? "online" : "offline"}`;
  return { slotKey, targetOnline };
}
var autoHoursApplying = false;
async function applyAutoBusinessHours(env, map) {
  if (map.auto_hours_enabled === "0" || autoHoursApplying) return map;
  const { slotKey, targetOnline } = getCurrentBusinessSlot();
  if (map.auto_hours_last_slot === slotKey) return map;
  autoHoursApplying = true;
  try {
    const onlineVal = targetOnline ? "1" : "0";
    const kpayVal = targetOnline ? "1" : "0";
    const mmqrVal = targetOnline ? "0" : "1";
    const wasOffline = map.admin_online === "0";
    await setSettingsBatch(env, {
      admin_online: onlineVal,
      kpay_enabled: kpayVal,
      mmqr_enabled: mmqrVal,
      auto_hours_last_slot: slotKey
    });
    if (targetOnline && wasOffline) {
      const adminId = (env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim();
      if (adminId) {
        try {
          await ensureSupportTicketsTable(env);
          const [po, pt, ptk] = await Promise.all([
            env.DB.prepare(
              "SELECT COUNT(*) AS cnt FROM bot_orders WHERE status IN ('pending_review', 'approved')"
            ).first(),
            env.DB.prepare(
              "SELECT COUNT(*) AS cnt FROM bot_topups WHERE status = 'pending_review'"
            ).first(),
            env.DB.prepare(
              "SELECT COUNT(*) AS cnt FROM bot_support_tickets WHERE status = 'open'"
            ).first()
          ]);
          const oCnt = po?.cnt ?? 0;
          const tCnt = pt?.cnt ?? 0;
          const kCnt = ptk?.cnt ?? 0;
          const briefText = `<b>\u2600\uFE0F \u1019\u1004\u103A\u1039\u1002\u101C\u102C\u1014\u1036\u1014\u1000\u103A\u1001\u1004\u103A\u1038\u1015\u102B \u2014 \u1006\u102D\u102F\u1004\u103A\u1016\u103D\u1004\u1037\u103A\u1001\u103B\u102D\u1014\u103A (9:00 AM Online)</b>
Status: <b>\u{1F7E2} Online</b> (KBZPay: ON \xB7 MMQR: OFF)

<b>\u100A\u1010\u103D\u1004\u103A\u1038\u1001\u103B\u1004\u103A\u1038 \u101D\u1004\u103A\u1011\u102C\u1038\u101E\u1031\u102C Pending \u1005\u102C\u101B\u1004\u103A\u1038:</b>
\u2022 Orders: <b>${oCnt}</b>
\u2022 Top-Ups: <b>${tCnt}</b>
\u2022 Support Tickets: <b>${kCnt}</b>`;
          await sendMessage(env, adminId, briefText, {
            inline_keyboard: [
              [
                { text: `\u{1F4E6} Orders (${oCnt})`, callback_data: "adm:orders", style: oCnt > 0 ? "success" : "primary" },
                { text: `\u{1F3AB} Tickets (${kCnt})`, callback_data: "adm:tickets", style: kCnt > 0 ? "success" : "primary" }
              ],
              [{ text: "Admin Panel", callback_data: "adm:home", style: "primary" }]
            ]
          });
        } catch {
        }
      }
    }
    return {
      ...map,
      admin_online: onlineVal,
      kpay_enabled: kpayVal,
      mmqr_enabled: mmqrVal,
      auto_hours_last_slot: slotKey
    };
  } finally {
    autoHoursApplying = false;
  }
}
async function getSettings(env, forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && settingsCache && settingsCache.exp > now) {
    return applyAutoBusinessHours(env, settingsCache.data);
  }
  if (!forceFresh) {
    const edgeHit = await readEdgeCache(EDGE_SETTINGS_KEY);
    if (edgeHit && typeof edgeHit === "object") {
      settingsCache = { data: edgeHit, exp: now + 6e4 };
      return applyAutoBusinessHours(env, edgeHit);
    }
  }
  const rows = await env.DB.prepare("SELECT key, value FROM bot_settings").all();
  const map = {};
  for (const r of rows.results) map[r.key] = r.value;
  settingsCache = { data: map, exp: now + 6e4 };
  void writeEdgeCache(EDGE_SETTINGS_KEY, map, EDGE_TTL_SEC);
  return applyAutoBusinessHours(env, map);
}
async function setSetting(env, key, value) {
  await withD1Retry(
    () => env.DB.prepare(
      "INSERT INTO bot_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(key, value).run()
  );
  if (settingsCache) settingsCache.data[key] = value;
  purgeEdgeCache(EDGE_SETTINGS_KEY);
}
async function isDuplicateTxnRef(env, rawRef) {
  const ref = rawRef.trim().toUpperCase();
  if (ref.length < 4) return false;
  const [inOrders, inTopups] = await Promise.all([
    env.DB.prepare(
      "SELECT id FROM bot_orders WHERE UPPER(txn_ref) = ? AND status NOT IN ('rejected', 'cancelled') LIMIT 1"
    ).bind(ref).first(),
    env.DB.prepare(
      "SELECT id FROM bot_topups WHERE UPPER(txn_ref) = ? AND status != 'rejected' LIMIT 1"
    ).bind(ref).first()
  ]);
  return Boolean(inOrders || inTopups);
}
async function atomicDeductBalance(env, telegramId, amount) {
  if (amount <= 0) return true;
  const res = await withD1Retry(
    () => env.DB.prepare(
      "UPDATE bot_users SET balance = balance - ?, updated_at = ? WHERE telegram_id = ? AND balance >= ?"
    ).bind(amount, nowSec(), telegramId, amount).run()
  );
  userCache.delete(telegramId);
  return (res.meta?.changes ?? 0) > 0;
}
async function addBalance(env, telegramId, amount) {
  if (amount <= 0) return;
  await withD1Retry(
    () => env.DB.prepare("UPDATE bot_users SET balance = balance + ?, updated_at = ? WHERE telegram_id = ?").bind(amount, nowSec(), telegramId).run()
  );
  userCache.delete(telegramId);
}
async function popStockKeys(env, productId, qty, orderId) {
  return withProductStockLock(env, productId, async () => {
    const rows = await env.DB.prepare(
      "SELECT id, key_text FROM bot_stock_keys WHERE product_id = ? AND used = 0 ORDER BY id ASC LIMIT ?"
    ).bind(productId, qty).all();
    if (rows.results.length < qty) return null;
    const ids = rows.results.map((r) => r.id);
    const placeholders = ids.map(() => "?").join(",");
    const batchRes = await withD1Retry(
      () => env.DB.batch([
        env.DB.prepare(
          `UPDATE bot_stock_keys SET used = 1, order_id = ? WHERE id IN (${placeholders}) AND used = 0`
        ).bind(orderId, ...ids),
        env.DB.prepare(
          "UPDATE bot_products SET stock = (SELECT COUNT(*) FROM bot_stock_keys WHERE product_id = ? AND used = 0), updated_at = ? WHERE id = ?"
        ).bind(productId, nowSec(), productId)
      ])
    );
    const changed = Number(batchRes[0]?.meta?.changes ?? ids.length);
    if (changed < qty) return null;
    invalidateProductsCache();
    return rows.results.map((r) => r.key_text);
  });
}
async function clearExpiredUnpaidOrders(env) {
  const now = nowSec();
  const cutoff = now - STOCK_LOCK_SECONDS;
  const expiredSplits = await env.DB.prepare(
    "SELECT id, telegram_id, payment_method FROM bot_orders WHERE status = 'pending_payment' AND created_at < ? AND payment_method LIKE 'split_%'"
  ).bind(cutoff).all();
  const res = await env.DB.prepare(
    "UPDATE bot_orders SET status = 'cancelled', updated_at = ? WHERE status = 'pending_payment' AND created_at < ?"
  ).bind(now, cutoff).run();
  let refundedSplits = 0;
  for (const row of expiredSplits.results) {
    const sp = parseSplitMethod(row.payment_method);
    if (sp.isSplit && sp.walletUsed > 0) {
      await addBalance(env, row.telegram_id, sp.walletUsed);
      refundedSplits++;
    }
  }
  const cleared = Number(res.meta?.changes ?? 0);
  if (cleared > 0) invalidateProductsCache();
  return { cleared, refundedSplits };
}
async function runCleanupCron(env) {
  const now = nowSec();
  await clearExpiredUnpaidOrders(env);
  const freshSettings = await getSettings(env, true);
  if (freshSettings.admin_online !== "0") {
    const adminId = (env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim();
    if (adminId) {
      try {
        const staleCutoff = now - 1200;
        const staleRows = await env.DB.prepare(
          "SELECT id, order_no, product_name, updated_at FROM bot_orders WHERE status = 'pending_review' AND updated_at < ? ORDER BY updated_at ASC LIMIT 8"
        ).bind(staleCutoff).all();
        if (staleRows.results.length > 0) {
          const prevSet = new Set(
            (freshSettings.stale_pinged_ids || "").split(",").map((s) => s.trim()).filter(Boolean)
          );
          const freshStale = staleRows.results.filter((r) => !prevSet.has(String(r.id)));
          if (freshStale.length > 0) {
            const lines = freshStale.map((r) => {
              const mins = Math.max(20, Math.round((now - r.updated_at) / 60));
              return `\u2022 <code>${r.order_no}</code> \u2014 ${r.product_name.slice(0, 28)} (${mins}m)`;
            });
            await sendMessage(
              env,
              adminId,
              `<b>\u23F0 \u1019\u1005\u1005\u103A\u101B\u101E\u1031\u1038\u101E\u1031\u102C Order \u101E\u1010\u102D\u1015\u1031\u1038\u1001\u103B\u1000\u103A (20+ \u1019\u102D\u1014\u1005\u103A)</b>

${lines.join("\n")}`,
              {
                inline_keyboard: [
                  [{ text: `\u{1F4E6} Open Orders (${staleRows.results.length})`, callback_data: "adm:orders", style: "success" }]
                ]
              }
            );
            for (const r of freshStale) prevSet.add(String(r.id));
            const trimmed = Array.from(prevSet).slice(-50).join(",");
            await setSetting(env, "stale_pinged_ids", trimmed);
          }
        }
      } catch {
      }
    }
  }
  const lastOpt = Number(freshSettings.last_pragma_opt || 0);
  if (now - lastOpt >= 86400) {
    try {
      await withD1Retry(() => env.DB.prepare("PRAGMA optimize").run());
      await setSetting(env, "last_pragma_opt", String(now));
    } catch {
    }
  }
}
var ensuredTicketsTable = false;
async function ensureSupportTicketsTable(env) {
  if (ensuredTicketsTable) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS bot_support_tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        telegram_id INTEGER NOT NULL,
        username TEXT,
        first_name TEXT,
        message_text TEXT,
        photo_file_id TEXT,
        admin_msg_id INTEGER,
        status TEXT NOT NULL DEFAULT 'open',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`
    ).run();
    ensuredTicketsTable = true;
  } catch {
  }
}
var STOCK_LOCK_SECONDS = 900;
async function getReservedStock(env, productId) {
  const cutoff = nowSec() - STOCK_LOCK_SECONDS;
  const row = await env.DB.prepare(
    "SELECT COALESCE(SUM(quantity), 0) AS qty FROM bot_orders WHERE product_id = ? AND status = 'pending_payment' AND created_at > ?"
  ).bind(productId, cutoff).first();
  return Number(row?.qty ?? 0);
}
var ensuredWarrantyTable = false;
async function ensureWarrantyClaimsTable(env) {
  if (ensuredWarrantyTable) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS bot_warranty_claims (
        order_id INTEGER PRIMARY KEY,
        telegram_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'reviewing',
        note TEXT,
        photo_file_id TEXT,
        updated_at INTEGER NOT NULL
      )`
    ).run();
    try {
      await env.DB.prepare("ALTER TABLE bot_warranty_claims ADD COLUMN photo_file_id TEXT").run();
    } catch {
    }
    ensuredWarrantyTable = true;
  } catch {
  }
}
async function getWarrantyClaim(env, orderId) {
  await ensureWarrantyClaimsTable(env);
  try {
    return await env.DB.prepare("SELECT * FROM bot_warranty_claims WHERE order_id = ?").bind(orderId).first();
  } catch {
    return null;
  }
}
async function upsertWarrantyClaim(env, orderId, telegramId, status, note, photoFileId) {
  await ensureWarrantyClaimsTable(env);
  await env.DB.prepare(
    `INSERT INTO bot_warranty_claims (order_id, telegram_id, status, note, photo_file_id, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(order_id) DO UPDATE SET
       status = excluded.status,
       note = excluded.note,
       photo_file_id = COALESCE(excluded.photo_file_id, bot_warranty_claims.photo_file_id),
       updated_at = excluded.updated_at`
  ).bind(orderId, telegramId, status, note ?? null, photoFileId ?? null, nowSec()).run();
}
function formatWarrantyBadge(status) {
  switch (status) {
    case "reviewing":
      return "\u{1F7E1} Reviewing (Admin \u1005\u1005\u103A\u1006\u1031\u1038\u1014\u1031\u1006\u1032)";
    case "replaced":
      return "\u{1F7E2} Replaced (\u1021\u101E\u1005\u103A\u1021\u1005\u102C\u1038\u1011\u102D\u102F\u1038\u1015\u1031\u1038\u1015\u103C\u102E\u1038)";
    case "refunded":
      return "\u{1F4B8} Refunded (Wallet \u101E\u102D\u102F\u1037 \u1015\u103C\u1014\u103A\u1021\u1019\u103A\u1038\u1015\u103C\u102E\u1038)";
    case "rejected":
      return "\u{1F534} Rejected (\u1004\u103C\u1004\u103A\u1038\u1015\u101A\u103A\u1015\u103C\u102E\u1038)";
    default:
      return status;
  }
}
var ensuredSlipHashTable = false;
async function ensureSlipHashesTable(env) {
  if (ensuredSlipHashTable) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS bot_slip_hashes (
        file_unique_id TEXT PRIMARY KEY,
        ref_type TEXT NOT NULL,
        ref_id INTEGER NOT NULL,
        telegram_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      )`
    ).run();
    ensuredSlipHashTable = true;
  } catch {
  }
}
async function checkAndRecordSlipHash(env, fileUniqueId, refType, refId, telegramId) {
  if (!fileUniqueId) return { isDuplicate: false };
  await ensureSlipHashesTable(env);
  try {
    const existing = await env.DB.prepare(
      "SELECT ref_type, ref_id FROM bot_slip_hashes WHERE file_unique_id = ? LIMIT 1"
    ).bind(fileUniqueId).first();
    if (existing && !(existing.ref_type === refType && existing.ref_id === refId)) {
      return { isDuplicate: true, prevRef: `${existing.ref_type.toUpperCase()} #${existing.ref_id}` };
    }
    if (!existing) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO bot_slip_hashes (file_unique_id, ref_type, ref_id, telegram_id, created_at) VALUES (?, ?, ?, ?, ?)"
      ).bind(fileUniqueId, refType, refId, telegramId, nowSec()).run();
    }
  } catch {
  }
  return { isDuplicate: false };
}
var ensuredOrderNotesTable = false;
async function ensureOrderNotesTable(env) {
  if (ensuredOrderNotesTable) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS bot_order_notes (
        order_id INTEGER PRIMARY KEY,
        target_email TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )`
    ).run();
    ensuredOrderNotesTable = true;
  } catch {
  }
}
async function saveOrderTargetEmail(env, orderId, email) {
  if (!email.trim()) return;
  await ensureOrderNotesTable(env);
  await env.DB.prepare(
    "INSERT OR REPLACE INTO bot_order_notes (order_id, target_email, created_at) VALUES (?, ?, ?)"
  ).bind(orderId, email.trim().slice(0, 120), nowSec()).run();
}
async function getOrderTargetEmail(env, orderId) {
  await ensureOrderNotesTable(env);
  try {
    const row = await env.DB.prepare("SELECT target_email FROM bot_order_notes WHERE order_id = ?").bind(orderId).first();
    return row?.target_email ?? null;
  } catch {
    return null;
  }
}
async function getLastUserTargetEmail(env, telegramId) {
  await ensureOrderNotesTable(env);
  try {
    const row = await env.DB.prepare(
      `SELECT n.target_email
       FROM bot_order_notes n
       INNER JOIN bot_orders o ON n.order_id = o.id
       WHERE o.telegram_id = ?
       ORDER BY n.created_at DESC
       LIMIT 1`
    ).bind(telegramId).first();
    return row?.target_email ?? null;
  } catch {
    return null;
  }
}
var ensuredAdminNotesTable = false;
async function ensureAdminOrderNotesTable(env) {
  if (ensuredAdminNotesTable) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS bot_admin_order_notes (
        order_id INTEGER PRIMARY KEY,
        note TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`
    ).run();
    ensuredAdminNotesTable = true;
  } catch {
  }
}
async function getAdminOrderNote(env, orderId) {
  await ensureAdminOrderNotesTable(env);
  try {
    const row = await env.DB.prepare("SELECT note FROM bot_admin_order_notes WHERE order_id = ?").bind(orderId).first();
    return row?.note ?? null;
  } catch {
    return null;
  }
}
async function setAdminOrderNote(env, orderId, note) {
  await ensureAdminOrderNotesTable(env);
  const clean = note.trim().slice(0, 400);
  if (!clean || clean.toUpperCase() === "OFF") {
    await withD1Retry(
      () => env.DB.prepare("DELETE FROM bot_admin_order_notes WHERE order_id = ?").bind(orderId).run()
    );
    return;
  }
  await withD1Retry(
    () => env.DB.prepare(
      "INSERT OR REPLACE INTO bot_admin_order_notes (order_id, note, updated_at) VALUES (?, ?, ?)"
    ).bind(orderId, clean, nowSec()).run()
  );
}

// src/ai.ts
var AI_STOP_CACHE_BASE = "https://tmtech-cache.internal/ai-stop/";
var localStoppedStreams = /* @__PURE__ */ new Map();
function stopKeys(chatId, draftId) {
  const keys = [`${chatId}:any`];
  if (draftId && draftId > 0) keys.push(`${chatId}:${draftId}`);
  return keys;
}
async function markAiStreamStopped(chatId, draftId) {
  const exp = Date.now() + 6e4;
  for (const k of stopKeys(chatId, draftId)) {
    localStoppedStreams.set(k, exp);
  }
  try {
    const cache = caches.default;
    if (cache) {
      await Promise.all(
        stopKeys(chatId, draftId).map(
          (k) => cache.put(
            new Request(AI_STOP_CACHE_BASE + encodeURIComponent(k)),
            new Response("1", { headers: { "cache-control": "max-age=60" } })
          )
        )
      );
    }
  } catch {
  }
}
async function clearAiStreamStop(chatId, draftId) {
  for (const k of stopKeys(chatId, draftId)) {
    localStoppedStreams.delete(k);
  }
  try {
    const cache = caches.default;
    if (cache) {
      await Promise.all(
        stopKeys(chatId, draftId).map(
          (k) => cache.delete(new Request(AI_STOP_CACHE_BASE + encodeURIComponent(k)))
        )
      );
    }
  } catch {
  }
}
async function isAiStreamStopped(chatId, draftId) {
  const now = Date.now();
  for (const k of stopKeys(chatId, draftId)) {
    const exp = localStoppedStreams.get(k);
    if (exp && exp > now) return true;
    if (exp && exp <= now) localStoppedStreams.delete(k);
  }
  try {
    const cache = caches.default;
    if (!cache) return false;
    const checks = await Promise.all(
      stopKeys(chatId, draftId).map(
        (k) => cache.match(new Request(AI_STOP_CACHE_BASE + encodeURIComponent(k)))
      )
    );
    return checks.some(Boolean);
  } catch {
    return false;
  }
}
function extractBudgetMaxMmk(q) {
  const norm = q.replace(/[၀-၉]/g, (ch) => String(ch.charCodeAt(0) - 4160));
  const m = norm.match(/(\d[\d,]{2,7})\s*(?:ks|mmk|ကျပ်|အောက်|under|below)?/i);
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(val) || val < 1e3) return null;
  if (/အောက်|under|below|max|budget|အထိ/i.test(norm)) return val;
  return null;
}
function scoreProductForQuery(p, qLower, budgetMax) {
  let score = 0;
  const hay = `${p.category} ${p.name}`.toLowerCase();
  const tokens = qLower.split(/[\s,./!?()]+/).filter((t) => t.length >= 2);
  for (const t of tokens) {
    if (hay.includes(t)) score += 6;
  }
  const intentMap = [
    [/youtube|ကြော်ငြာ|ဗီဒီယိုကြည့်|yt/i, /youtube|yt/i],
    [/video|edit|တည်းဖြတ်|capcut|alight|premiere|filmora/i, /capcut|alight|adobe|premiere|filmora|canva/i],
    [/design|ပုံပြင်|canva|photoshop|adobe|logo/i, /canva|adobe|photoshop|figma|picsart/i],
    [/ai|chatgpt|gpt|claude|gemini|grok|cursor|perplexity|စာရေး|coding/i, /chatgpt|gpt|claude|gemini|grok|cursor|perplexity|copilot|ai/i],
    [/vpn|လိုင်းကျော်|မြန်|nord|express|surfshark|outline/i, /vpn|nord|express|surfshark|outline|proton|windscribe/i],
    [/movie|ရုပ်ရှင်|netflix|disney|prime|hbo|viu/i, /netflix|disney|prime|hbo|viu|apple tv/i],
    [/music|သီချင်း|spotify|apple music/i, /spotify|music|youtube/i],
    [/office|pdf|word|excel|microsoft|365|google one|drive|storage/i, /office|microsoft|365|adobe|google one|icloud|dropbox/i],
    [/၁\s*နှစ်|1\s*year|1y|annual|တစ်နှစ်/i, /1\s*year|12\s*month|1y|year|annual/i],
    [/၁\s*လ|1\s*month|1m|တစ်လ/i, /1\s*month|30\s*day|1m/i]
  ];
  for (const [qRe, pRe] of intentMap) {
    if (qRe.test(qLower) && pRe.test(hay)) score += 10;
  }
  if (budgetMax !== null) {
    if (p.price <= budgetMax) score += 8;
    else score -= 12;
  }
  if (/ဈေးအသက်သာဆုံး|အသက်သာဆုံး|cheapest|cheap|ဈေးပေါ/i.test(qLower)) {
    score += Math.max(0, 6 - Math.floor(p.price / 1e4));
  }
  return score;
}
function formatAiReplyHtml(raw) {
  const cleaned = raw.replace(/\n?RECOMMEND_IDS:.*$/is, "").replace(/\[ID:\s*\d+\]\s*/gi, "").trim();
  if (!cleaned) return "";
  let html = escHtml(cleaned);
  html = html.replace(/\*\*([^\n*]+?)\*\*/g, "<b>$1</b>");
  html = html.replace(/`([^\n`]+?)`/g, "<code>$1</code>");
  html = html.replace(/^(\s*)[*\-]\s+/gm, "$1\u2022 ");
  return html;
}
var _aiHistoryTableReady = false;
async function ensureAiHistoryTable(env) {
  if (_aiHistoryTableReady) return;
  try {
    await env.DB.batch([
      env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS bot_ai_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          telegram_id INTEGER NOT NULL,
          role TEXT NOT NULL,
          content TEXT NOT NULL,
          created_at INTEGER NOT NULL
        )`
      ),
      env.DB.prepare(
        `CREATE INDEX IF NOT EXISTS idx_ai_hist_user ON bot_ai_history(telegram_id, id)`
      )
    ]);
    _aiHistoryTableReady = true;
  } catch {
  }
}
async function clearAiHistory(env, telegramId) {
  try {
    await ensureAiHistoryTable(env);
    await env.DB.prepare("DELETE FROM bot_ai_history WHERE telegram_id = ?").bind(telegramId).run();
  } catch {
  }
}
async function loadAiHistory(env, telegramId, limit = 10) {
  try {
    await ensureAiHistoryTable(env);
    const rows = await env.DB.prepare(
      "SELECT role, content FROM bot_ai_history WHERE telegram_id = ? ORDER BY id DESC LIMIT ?"
    ).bind(telegramId, limit).all();
    return rows.results.reverse().filter((r) => (r.role === "user" || r.role === "assistant") && r.content).map((r) => ({ role: r.role, content: r.content.slice(0, 700) }));
  } catch {
    return [];
  }
}
async function saveAiTurn(env, telegramId, userMsg, assistantMsg) {
  try {
    await ensureAiHistoryTable(env);
    const now = Math.floor(Date.now() / 1e3);
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO bot_ai_history (telegram_id, role, content, created_at) VALUES (?, 'user', ?, ?)"
      ).bind(telegramId, userMsg.slice(0, 700), now),
      env.DB.prepare(
        "INSERT INTO bot_ai_history (telegram_id, role, content, created_at) VALUES (?, 'assistant', ?, ?)"
      ).bind(telegramId, assistantMsg.slice(0, 900), now),
      env.DB.prepare(
        `DELETE FROM bot_ai_history
         WHERE telegram_id = ? AND id NOT IN (
           SELECT id FROM bot_ai_history WHERE telegram_id = ? ORDER BY id DESC LIMIT 16
         )`
      ).bind(telegramId, telegramId)
    ]);
  } catch {
  }
}
async function askAiShoppingConcierge(env, userQuestion, storeName, adminUsername, streamChatId, settings) {
  if (!env.AI) {
    return {
      answer: `AI Assistant \u1000\u102D\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u1010\u101A\u103A\u104B` + (adminUsername ? ` Admin @${adminUsername.replace(/^@/, "")} \u1006\u102E \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1019\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A\u104B` : ""),
      recommended: []
    };
  }
  const userId = streamChatId || 0;
  const [allProds, history, userRow, recentOrders] = await Promise.all([
    env.DB.prepare(
      "SELECT id, category, name, price, stock, warranty FROM bot_products WHERE active = 1 AND stock > 0 ORDER BY price ASC LIMIT 200"
    ).all(),
    userId ? loadAiHistory(env, userId, 10) : Promise.resolve([]),
    userId ? env.DB.prepare("SELECT balance, first_name FROM bot_users WHERE telegram_id = ?").bind(userId).first() : Promise.resolve(null),
    userId ? env.DB.prepare(
      "SELECT order_no, product_name, status, total_amount FROM bot_orders WHERE telegram_id = ? ORDER BY id DESC LIMIT 3"
    ).bind(userId).all() : Promise.resolve({ results: [] })
  ]);
  const recentUserCtx = history.filter((h) => h.role === "user").slice(-2).map((h) => h.content).join(" ");
  const combinedQuery = `${userQuestion} ${recentUserCtx}`.trim();
  const qLower = combinedQuery.toLowerCase();
  const budgetMax = extractBudgetMaxMmk(combinedQuery);
  const scored = allProds.results.map((p) => ({ p, s: scoreProductForQuery(p, qLower, budgetMax) })).sort((a, b) => b.s - a.s || a.p.price - b.p.price);
  const topCatalog = scored.slice(0, 40).map((x) => x.p);
  const byId = new Map(allProds.results.map((p) => [p.id, p]));
  const catMap = /* @__PURE__ */ new Map();
  for (const p of allProds.results) {
    const c = p.category || "Other";
    const cur = catMap.get(c);
    if (!cur) catMap.set(c, { cnt: 1, min: p.price, max: p.price });
    else {
      cur.cnt++;
      if (p.price < cur.min) cur.min = p.price;
      if (p.price > cur.max) cur.max = p.price;
    }
  }
  const catSummary = [...catMap.entries()].map(([c, v]) => `${c} (${v.cnt} items, ${fmtMmk(v.min)}\u2013${fmtMmk(v.max)})`).join(" | ");
  const catalogLines = topCatalog.length ? topCatalog.map(
    (p) => `- [ID:${p.id}] [${p.category}] ${p.name}: ${fmtMmk(p.price)} | Stock: ${p.stock} | Warranty: ${p.warranty || "Standard"}`
  ).join("\n") : "(No in-stock products)";
  const isOffline = settings?.admin_online === "0";
  const adminHandle = adminUsername ? `@${adminUsername.replace(/^@/, "")}` : "Admin";
  const userCtxLines = [];
  if (userRow) {
    userCtxLines.push(`Customer Wallet Balance: ${fmtMmk(userRow.balance || 0)}`);
  }
  if (recentOrders.results.length) {
    userCtxLines.push(
      `Customer Recent Orders: ` + recentOrders.results.map((o) => `${o.order_no} (${o.product_name}, ${fmtMmk(o.total_amount)}, status=${o.status})`).join(" ; ")
    );
  }
  const systemPrompt = [
    `You are the intelligent, friendly, conversational AI Assistant for "${storeName}" (TM-Tech Digital Store), a Myanmar digital accounts & AI subscriptions shop inside Telegram. Chat naturally like Gemini, ChatGPT, or Claude \u2014 warm, clear, thorough yet concise, and directly answering anything the customer asks about the store, products, comparisons, pricing, how to buy/pay/top-up, warranty, login/2FA setup, order status, or digital tools advice.`,
    `Language & Tone: Reply in smooth, natural everyday Burmese (spoken polite Myanmar style like a knowledgeable friend \u2014 avoid stiff textbook/translated Burmese). If the user writes in English, reply in English. Always finish your sentences completely and remember previous turns naturally.`,
    `Store Info & Rules:
- Store: ${storeName} | Admin: ${adminHandle} | Status: ${isOffline ? "Admin currently Offline (Auto-online 09:00 AM MMT; orders can still be placed 24/7)" : "Admin Online (Hours: 09:00 AM \u2013 12:30 AM MMT)"}
- Payments: MyanMyanPay Auto MMQR (instant auto-verified), KBZPay / WavePay manual slip, In-Bot Wallet (1-tap instant checkout), and Split Payment (Wallet + KBZPay/MMQR).
- How to Buy: Tap "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A" \u2192 choose brand & product \u2192 Buy Now \u2192 pay \u2192 receive Account/Key inside Telegram.
- How to Top-Up: Tap "\u{1F4B3} \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A" \u2192 pick amount \u2192 pay via MMQR or KBZPay.
- Track Order: Tap "\u{1F4E6} Order \u1019\u103B\u102C\u1038" or send /track ORD-XXXXXX.
- Warranty & Issues: Open "\u{1F4E6} Order \u1019\u103B\u102C\u1038" \u2192 select delivered order \u2192 tap "\u{1F6E0} Warranty / \u1015\u103C\u103F\u1014\u102C\u1010\u1004\u103A\u101B\u1014\u103A" (or "\u{1F916} AI Setup & Login \u1021\u1000\u1030\u1021\u100A\u102E" for login/setup help, or "\u{1F510} Get 2FA Code" for 2FA codes).
- For refunds, manual slip issues, or human help: tap "\u{1F4AC} Support" or message ${adminHandle}.`,
    userCtxLines.length ? `Current Customer Account:
${userCtxLines.join("\n")}` : "",
    catSummary ? `All Available Store Categories (${allProds.results.length} total in-stock items):
${catSummary}` : "",
    `Most Relevant In-Stock Products (never invent prices or items not listed here):
${catalogLines}`,
    `Formatting: Never write [ID:...] inside your visible message text \u2014 only mention product names and MMK prices cleanly. At the VERY END of your reply on its own last line, ONLY if you recommended specific in-stock products from the list above, output their numeric IDs as: RECOMMEND_IDS: 12, 34 (max 3 IDs). Otherwise omit that line.`
  ].filter(Boolean).join("\n\n");
  const chatMessages = [
    { role: "system", content: systemPrompt },
    ...history,
    { role: "user", content: userQuestion.slice(0, 800) }
  ];
  const models = [
    "@cf/aisingapore/gemma-sea-lion-v4-27b-it",
    "@cf/google/gemma-3-12b-it",
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "@cf/meta/llama-3.1-8b-instruct"
  ];
  let rawReply = "";
  if (streamChatId) {
    for (const model of models) {
      if (rawReply) break;
      try {
        const streamOut = await env.AI.run(model, {
          messages: chatMessages,
          max_tokens: 1200,
          temperature: 0.6,
          stream: true
        });
        if (streamOut && typeof streamOut.getReader === "function") {
          const reader = streamOut.getReader();
          const decoder = new TextDecoder();
          const draftId = Math.max(1, Math.floor(Date.now() % 1e9));
          await clearAiStreamStop(streamChatId, draftId);
          let acc = "";
          let buf = "";
          let lastFlush = 0;
          let stoppedByUser = false;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split("\n");
            buf = lines.pop() || "";
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload || payload === "[DONE]") continue;
              try {
                const parsed = JSON.parse(payload);
                const chunk = parsed.response ?? parsed.choices?.[0]?.delta?.content ?? "";
                if (chunk) acc += chunk;
              } catch {
              }
            }
            const nowMs = Date.now();
            const previewHtml = formatAiReplyHtml(acc);
            if (previewHtml && nowMs - lastFlush >= 320) {
              lastFlush = nowMs;
              if (await isAiStreamStopped(streamChatId, draftId)) {
                stoppedByUser = true;
                try {
                  await reader.cancel();
                } catch {
                }
                break;
              }
              await sendMessageDraft(env, streamChatId, draftId, previewHtml, true);
            }
          }
          if (stoppedByUser) {
            await clearAiStreamStop(streamChatId, draftId);
            const partial = acc.replace(/\n?RECOMMEND_IDS:.*$/is, "").replace(/\[ID:\s*\d+\]\s*/gi, "").trim();
            const finalStopped = partial ? `${partial}

\u23F9 (AI \u1016\u103C\u1031\u1000\u103C\u102C\u1038\u1019\u103E\u102F\u1000\u102D\u102F \u101B\u1015\u103A\u1010\u1014\u1037\u103A\u101C\u102D\u102F\u1000\u103A\u1015\u102B\u1015\u103C\u102E)` : "\u23F9 AI \u1016\u103C\u1031\u1000\u103C\u102C\u1038\u1019\u103E\u102F\u1000\u102D\u102F \u101B\u1015\u103A\u1010\u1014\u1037\u103A\u101C\u102D\u102F\u1000\u103A\u1015\u102B\u1015\u103C\u102E\u104B";
            await sendMessageDraft(env, streamChatId, draftId, formatAiReplyHtml(finalStopped), false);
            return { answer: finalStopped, recommended: [] };
          }
          if (acc.trim()) {
            rawReply = acc.trim();
            await sendMessageDraft(env, streamChatId, draftId, formatAiReplyHtml(rawReply), false);
          }
        }
      } catch (err) {
        console.error("Workers AI stream error:", model, err);
      }
    }
  }
  if (!rawReply) {
    for (const model of models) {
      if (rawReply) break;
      try {
        const out = await env.AI.run(model, {
          messages: chatMessages,
          max_tokens: 1200,
          temperature: 0.6
        });
        const textOut = (out?.response ?? out?.choices?.[0]?.message?.content ?? "").trim();
        if (textOut) rawReply = textOut;
      } catch (err) {
        console.error("Workers AI error:", model, err);
      }
    }
  }
  if (!rawReply) {
    return {
      answer: `AI Assistant \u1001\u100F\u1019\u1021\u102C\u1038\u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u1010\u101A\u103A\u104B \u1001\u100F\u1014\u1031\u1019\u103E \u1015\u103C\u1014\u103A\u1019\u1031\u1038\u1000\u103C\u100A\u1037\u103A\u1015\u102B` + (adminUsername ? ` (\u101E\u102D\u102F\u1037) Admin @${adminUsername.replace(/^@/, "")} \u1006\u102E \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1019\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A\u104B` : "\u104B"),
      recommended: []
    };
  }
  const recIds = [];
  const tagMatch = rawReply.match(/RECOMMEND_IDS:\s*([0-9,\s]+)/i);
  if (tagMatch) {
    for (const part of tagMatch[1].split(",")) {
      const id = Number(part.trim());
      if (byId.has(id) && !recIds.includes(id)) recIds.push(id);
    }
  }
  const cleanAnswer = rawReply.replace(/\n?RECOMMEND_IDS:.*$/is, "").trim();
  if (userId && cleanAnswer) {
    await saveAiTurn(env, userId, userQuestion, cleanAnswer);
  }
  if (!recIds.length) {
    const ansLower = cleanAnswer.toLowerCase();
    for (const p of topCatalog) {
      if (ansLower.includes(p.name.toLowerCase())) {
        recIds.push(p.id);
        if (recIds.length >= 3) break;
      }
    }
  }
  const recommended = recIds.slice(0, 3).map((id) => byId.get(id)).filter(Boolean).map((p) => ({ id: p.id, name: p.name, price: p.price }));
  return { answer: cleanAnswer, recommended };
}
async function askAiSetupTutor(env, productName, category, usageGuide, warranty, userQuestion, photoFileId, streamChatId) {
  if (!env.AI) {
    return "AI Setup \u1021\u1000\u1030\u1021\u100A\u102E \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u1010\u101A\u103A\u104B Admin Support \u1001\u101C\u102F\u1010\u103A\u1019\u103E\u1010\u1005\u103A\u1006\u1004\u1037\u103A \u1019\u1031\u1038\u1019\u103C\u1014\u103A\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A\u104B";
  }
  let visionNote = "";
  if (photoFileId) {
    try {
      const diag = await analyzeWarrantyErrorScreenshot(env, photoFileId, productName, userQuestion);
      if (diag) {
        visionNote = diag.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      }
    } catch {
    }
  }
  const systemPrompt = [
    `You are an expert Burmese Post-Sale Setup & Login Tutor for a Myanmar digital accounts & subscriptions shop.`,
    `The buyer ALREADY purchased: "${productName}" (Category: ${category || "Digital Account"}).`,
    usageGuide ? `Official Usage Guide:
${usageGuide.slice(0, 700)}` : "",
    warranty ? `Warranty Rule: ${warranty}` : "",
    visionNote ? `Error Screenshot Analysis: ${visionNote.slice(0, 400)}` : "",
    `Give clear, practical, step-by-step setup or login troubleshooting in natural Burmese (under 8 short lines).`,
    `If the buyer is using a shared account, remind them NOT to change password/email/profile PIN.`,
    `Only suggest contacting Admin Support / Warranty if the account genuinely looks locked, expired, or needs replacement.`
  ].filter(Boolean).join("\n\n");
  const userMsg = (userQuestion || "Login / Setup \u1021\u1006\u1004\u1037\u103A\u1006\u1004\u1037\u103A \u1000\u1030\u100A\u102E\u1015\u103C\u1031\u102C\u1015\u103C\u1015\u1031\u1038\u1015\u102B").slice(0, 600);
  if (streamChatId) {
    try {
      const streamOut = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMsg }
        ],
        max_tokens: 380,
        stream: true
      });
      if (streamOut && typeof streamOut.getReader === "function") {
        const reader = streamOut.getReader();
        const decoder = new TextDecoder();
        const draftId = Math.max(1, Math.floor(Date.now() % 1e9));
        await clearAiStreamStop(streamChatId, draftId);
        let acc = "";
        let buf = "";
        let lastFlush = 0;
        let stoppedByUser = false;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const parsed = JSON.parse(payload);
              if (parsed.response) acc += parsed.response;
            } catch {
            }
          }
          const nowMs = Date.now();
          if (acc.trim() && nowMs - lastFlush >= 380) {
            lastFlush = nowMs;
            if (await isAiStreamStopped(streamChatId, draftId)) {
              stoppedByUser = true;
              try {
                await reader.cancel();
              } catch {
              }
              break;
            }
            void sendMessageDraft(env, streamChatId, draftId, escHtml(acc), true);
          }
        }
        if (stoppedByUser) {
          await clearAiStreamStop(streamChatId, draftId);
          const partial = acc.trim();
          const finalStopped = partial ? `${partial}

\u23F9 (AI \u1016\u103C\u1031\u1000\u103C\u102C\u1038\u1019\u103E\u102F\u1000\u102D\u102F \u101B\u1015\u103A\u1010\u1014\u1037\u103A\u101C\u102D\u102F\u1000\u103A\u1015\u102B\u1015\u103C\u102E)` : "\u23F9 AI \u1016\u103C\u1031\u1000\u103C\u102C\u1038\u1019\u103E\u102F\u1000\u102D\u102F \u101B\u1015\u103A\u1010\u1014\u1037\u103A\u101C\u102D\u102F\u1000\u103A\u1015\u102B\u1015\u103C\u102E\u104B";
          await sendMessageDraft(env, streamChatId, draftId, escHtml(finalStopped), false);
          return finalStopped;
        }
        if (acc.trim()) {
          await sendMessageDraft(env, streamChatId, draftId, escHtml(acc.trim()), false);
          return acc.trim();
        }
      }
    } catch {
    }
  }
  try {
    const out = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMsg }
      ],
      max_tokens: 380
    });
    const reply = out?.response?.trim();
    if (reply) return reply;
  } catch (err) {
    console.error("Workers AI setup tutor error:", err);
  }
  return "AI Setup \u1021\u1000\u1030\u1021\u100A\u102E \u1001\u100F\u1019\u1021\u102C\u1038\u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u1010\u101A\u103A\u104B Admin Support \u1001\u101C\u102F\u1010\u103A\u1000\u102D\u102F \u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 \u1019\u1031\u1038\u1019\u103C\u1014\u103A\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A\u104B";
}
function bytesToBase64(bytes) {
  let bin = "";
  const chunk = 32768;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}
async function runVisionSlipExtract(env, dataUri) {
  if (!env.AI) return "";
  const prompt = 'Read this Myanmar mobile payment receipt screenshot (KBZPay, WavePay, AYA Pay, CB Pay, MMQR). Return ONLY valid JSON with no extra text: {"amount": number_or_null, "txn_id": "string_or_empty", "app": "string_or_empty", "receiver": "string_or_empty"}. For amount, extract the numeric MMK transfer amount (positive integer, e.g. 16000). For txn_id, extract the full Transaction No / Reference / Order ID digits.';
  const payload = {
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: dataUri } }
        ]
      }
    ],
    max_tokens: 180,
    temperature: 0.1
  };
  try {
    const out = await env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", payload);
    const text = (out?.response || "").trim();
    if (text) return text;
  } catch (err) {
    const msg = String(err || "");
    if (msg.toLowerCase().includes("agree") || msg.toLowerCase().includes("license")) {
      try {
        await env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", { prompt: "agree" });
        const retry = await env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", payload);
        if (retry?.response?.trim()) return retry.response.trim();
      } catch {
      }
    }
  }
  try {
    const out2 = await env.AI.run("@cf/google/gemma-4-26b-a4b-it", payload);
    return (out2?.response || "").trim();
  } catch {
    return "";
  }
}
async function analyzePaymentSlip(env, slipFileId, expectedAmount, excludeTable, excludeId) {
  if (!env.AI || !slipFileId) {
    return { summaryHtml: "", aiAmount: null, aiTxnId: "", isDuplicate: false };
  }
  const file = await downloadTgFileBytes(env, slipFileId);
  if (!file) {
    return { summaryHtml: "", aiAmount: null, aiTxnId: "", isDuplicate: false };
  }
  const dataUri = `data:${file.mime};base64,${bytesToBase64(file.bytes)}`;
  const raw = await runVisionSlipExtract(env, dataUri);
  if (!raw) {
    return { summaryHtml: "", aiAmount: null, aiTxnId: "", isDuplicate: false };
  }
  let parsed = {};
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) parsed = JSON.parse(match[0]);
  } catch {
    return { summaryHtml: "", aiAmount: null, aiTxnId: "", isDuplicate: false };
  }
  const amtNum = typeof parsed.amount === "number" ? Math.round(Math.abs(parsed.amount)) : Number(String(parsed.amount ?? "").replace(/[^0-9]/g, "")) || null;
  const aiAmount = amtNum && amtNum > 0 ? amtNum : null;
  const aiTxnId = String(parsed.txn_id ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 32);
  const appName = String(parsed.app ?? "").trim().slice(0, 24);
  let isDuplicate = false;
  if (aiTxnId.length >= 6) {
    const last6 = aiTxnId.slice(-6);
    const [oDup, tDup] = await Promise.all([
      env.DB.prepare(
        `SELECT id FROM bot_orders
         WHERE status != 'rejected' AND status != 'cancelled'
           AND (UPPER(txn_ref) = ? OR UPPER(txn_ref) = ?)
           ${excludeTable === "order" ? "AND id != ?" : ""}
         LIMIT 1`
      ).bind(...excludeTable === "order" ? [aiTxnId, last6, excludeId] : [aiTxnId, last6]).first(),
      env.DB.prepare(
        `SELECT id FROM bot_topups
         WHERE status != 'rejected'
           AND (UPPER(txn_ref) = ? OR UPPER(txn_ref) = ?)
           ${excludeTable === "topup" ? "AND id != ?" : ""}
         LIMIT 1`
      ).bind(...excludeTable === "topup" ? [aiTxnId, last6, excludeId] : [aiTxnId, last6]).first()
    ]);
    if (oDup || tDup) isDuplicate = true;
  }
  const lines = [];
  if (aiAmount !== null) {
    const diff = Math.abs(aiAmount - expectedAmount);
    const matchTag = diff <= 100 ? `\u2705 Amount Match (${fmtMmk(aiAmount)}${appName ? ` \xB7 ${escHtml(appName)}` : ""})` : `\u26A0\uFE0F <b>Amount Mismatch!</b> (Slip: ${fmtMmk(aiAmount)} vs Expected: ${fmtMmk(expectedAmount)})`;
    lines.push(`\u{1F916} AI Slip: ${matchTag}`);
  } else if (appName) {
    lines.push(`\u{1F916} AI Slip: ${escHtml(appName)} (Amount \u1016\u1010\u103A\u1019\u101B\u1015\u102B \u2014 \u1000\u102D\u102F\u101A\u103A\u1010\u102D\u102F\u1004\u103A\u1005\u1005\u103A\u1015\u102B)`);
  }
  if (aiTxnId) {
    lines.push(
      isDuplicate ? `\u{1F6A8} <b>DUPLICATE TxID:</b> <code>${escHtml(aiTxnId)}</code> (\u1021\u101B\u1004\u103A\u101E\u102F\u1036\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038!)` : `\u{1F50E} AI TxID: <code>${escHtml(aiTxnId)}</code> \xB7 Unique \u2705`
    );
  }
  return {
    summaryHtml: lines.length ? `

${lines.join("\n")}
<i>(Final Approve/Reject: Admin \u1006\u102F\u1036\u1038\u1016\u103C\u1010\u103A\u101B\u1014\u103A)</i>` : "",
    aiAmount,
    aiTxnId,
    isDuplicate
  };
}
async function analyzeWarrantyErrorScreenshot(env, photoFileId, productName, errorText) {
  if (!env.AI || !photoFileId) return "";
  try {
    const file = await downloadTgFileBytes(env, photoFileId);
    if (!file) return "";
    const dataUri = `data:${file.mime};base64,${bytesToBase64(file.bytes)}`;
    const prompt = `You are a digital products support troubleshooter (Product: "${productName}"). Customer says: "${errorText.slice(0, 200)}". Read the error message shown in this screenshot and reply in VERY SHORT natural Burmese (max 2-3 short lines, plain text, no markdown). Give 1-2 quick self-fixes (e.g. turn on VPN/change region, clear app cache/re-login, check 2FA code, sign out other devices) if applicable. If the account looks banned/expired/password changed and requires seller replacement, simply say Admin \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038 \u1021\u1005\u102C\u1038\u1011\u102D\u102F\u1038/\u1016\u103C\u1031\u101B\u103E\u1004\u103A\u1038\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B`;
    const payload = {
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: dataUri } }
          ]
        }
      ],
      max_tokens: 180,
      temperature: 0.2
    };
    try {
      const out = await env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", payload);
      const t = (out?.response || "").trim();
      if (t) return t.slice(0, 320);
    } catch {
    }
    try {
      const out2 = await env.AI.run("@cf/google/gemma-4-26b-a4b-it", payload);
      return (out2?.response || "").trim().slice(0, 320);
    } catch {
      return "";
    }
  } catch {
    return "";
  }
}

// src/totp.ts
var BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function normalizeBase32(input) {
  return input.toUpperCase().replace(/[\s\-=]/g, "");
}
function isValidBase32Secret(raw) {
  const clean = normalizeBase32(raw);
  if (clean.length < 16 || clean.length > 64) return false;
  return /^[A-Z2-7]+$/.test(clean);
}
function extractTotpSecret(rawText) {
  if (!rawText) return null;
  const uriMatch = rawText.match(/otpauth:\/\/totp\/[^\s]*[?&]secret=([A-Za-z2-7]+)/i);
  if (uriMatch && isValidBase32Secret(uriMatch[1])) {
    return normalizeBase32(uriMatch[1]);
  }
  const labelMatch = rawText.match(
    /(?:^|[\n|;,])\s*(?:2fa(?:\s*key|\s*secret|\s*code)?|totp(?:\s*key|\s*secret)?|auth(?:\s*key|\s*secret)?|secret(?:\s*key)?)\s*[:=\-]\s*([A-Za-z2-7][A-Za-z2-7\s\-]{14,80})/i
  );
  if (labelMatch) {
    const candidate = labelMatch[1].trim().split(/\s{2,}|\||\n/)[0].trim();
    if (isValidBase32Secret(candidate)) return normalizeBase32(candidate);
  }
  const parts = rawText.split(/[\n|;]+/);
  for (const line of parts) {
    const trimmed = line.trim();
    if (!trimmed || /https?:\/\//i.test(trimmed) || trimmed.includes("@")) continue;
    const subParts = trimmed.split(":");
    for (const sp of subParts) {
      const seg = sp.trim();
      if (/https?:\/\//i.test(seg) || seg.includes("@")) continue;
      const clean = normalizeBase32(seg);
      if (isValidBase32Secret(clean) && (/[2-7]/.test(clean) || seg === seg.toUpperCase())) {
        return clean;
      }
    }
  }
  return null;
}
function base32ToBytes(base32) {
  const clean = normalizeBase32(base32);
  if (!isValidBase32Secret(clean)) return null;
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) return null;
    value = value << 5 | idx;
    bits += 5;
    if (bits >= 8) {
      out.push(value >>> bits - 8 & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}
async function generateTotp(secretBase32, nowMs = Date.now(), stepSec = 30, digits = 6) {
  const keyBytes = base32ToBytes(secretBase32);
  if (!keyBytes || keyBytes.length === 0) return null;
  const epochSec = Math.floor(nowMs / 1e3);
  const counter = Math.floor(epochSec / stepSec);
  const remainingSec = stepSec - epochSec % stepSec;
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 4294967296), false);
  view.setUint32(4, counter >>> 0, false);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, counterBuf));
  const offset = sig[sig.length - 1] & 15;
  const binCode = (sig[offset] & 127) << 24 | (sig[offset + 1] & 255) << 16 | (sig[offset + 2] & 255) << 8 | sig[offset + 3] & 255;
  const mod = 10 ** digits;
  const code = String(binCode % mod).padStart(digits, "0");
  return { code, remainingSec };
}

// src/mmpay.ts
var cachedWorkerOrigin = "https://tmtech-bot.dpmmxrolando529810.workers.dev";
function setWorkerOrigin(origin) {
  if (origin && origin.startsWith("https://")) cachedWorkerOrigin = origin;
}
function getMmPayCallbackUrl() {
  return `${cachedWorkerOrigin}/webhooks/mmpay`;
}
function isMmPayConfigured(env) {
  return Boolean(
    env.MMPAY_APP_ID?.trim() && env.MMPAY_PUBLISHABLE_KEY?.trim() && env.MMPAY_SECRET_KEY?.trim()
  );
}
function isMmPaySandbox(env) {
  const pk = env.MMPAY_PUBLISHABLE_KEY || "";
  const sk = env.MMPAY_SECRET_KEY || "";
  if (env.MMPAY_ENV?.toLowerCase() === "sandbox") return true;
  if (env.MMPAY_ENV?.toLowerCase() === "production") return false;
  return pk.includes("_test_") || sk.includes("_test_");
}
function getApiBaseUrl(env) {
  return (env.MMPAY_API_BASE_URL || "https://api.myanmyanpay.com").replace(/\/+$/, "");
}
async function hmacSha256Hex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
async function mmPayHandshake(env, orderId, orderNonce) {
  const sandbox = isMmPaySandbox(env);
  const endpoint = `${getApiBaseUrl(env)}/payments/${sandbox ? "sandbox-handshake" : "handshake"}`;
  const bodyString = JSON.stringify({ orderId, nonce: orderNonce });
  const hsNonce = Date.now().toString();
  const sig = await hmacSha256Hex(env.MMPAY_SECRET_KEY, `${hsNonce}.${bodyString}`);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      body: bodyString,
      headers: {
        Authorization: `Bearer ${env.MMPAY_PUBLISHABLE_KEY}`,
        "X-Mmpay-Nonce": hsNonce,
        "X-Mmpay-Signature": sig,
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(1e4)
    });
    const data = await res.json();
    if (!res.ok || !data.token) {
      return { ok: false, error: data.message || data.error || `HTTP ${res.status}` };
    }
    return { ok: true, token: data.token };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "handshake_error" };
  }
}
async function createMmPayQr(env, params) {
  if (!isMmPayConfigured(env)) {
    return { ok: false, error: "mmpay_not_configured" };
  }
  const sandbox = isMmPaySandbox(env);
  const endpoint = `${getApiBaseUrl(env)}/payments/${sandbox ? "sandbox-create" : "create"}`;
  const nonce = Date.now().toString();
  const payload = {
    appId: env.MMPAY_APP_ID,
    nonce,
    amount: Math.round(params.amount),
    orderId: params.orderId,
    callbackUrl: params.callbackUrl,
    customMessage: (params.customMessage || "TM-Tech Store").slice(0, 140),
    items: params.items
  };
  const bodyString = JSON.stringify(payload);
  const sig = await hmacSha256Hex(env.MMPAY_SECRET_KEY, `${nonce}.${bodyString}`);
  const hs = await mmPayHandshake(env, params.orderId, nonce);
  if (!hs.ok || !hs.token) {
    return { ok: false, error: `Handshake failed: ${hs.error}` };
  }
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      body: bodyString,
      headers: {
        Authorization: `Bearer ${env.MMPAY_PUBLISHABLE_KEY}`,
        "X-Mmpay-Btoken": hs.token,
        "X-Mmpay-Nonce": nonce,
        "X-Mmpay-Signature": sig,
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(12e3)
    });
    const data = await res.json();
    if (!res.ok || !data.qr) {
      return { ok: false, error: data.message || data.error || `HTTP ${res.status}` };
    }
    const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=512x512&margin=16&data=${encodeURIComponent(
      data.qr
    )}`;
    return {
      ok: true,
      qr: data.qr,
      qrImageUrl,
      vendorQrRefId: data.vendorQrRefId,
      isSandbox: sandbox
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "create_error" };
  }
}
async function cancelMmPayOrder(env, orderId) {
  if (!isMmPayConfigured(env)) return;
  const sandbox = isMmPaySandbox(env);
  const endpoint = `${getApiBaseUrl(env)}/payments/${sandbox ? "sandbox-cancel" : "cancel"}`;
  const nonce = Date.now().toString();
  const bodyString = JSON.stringify({ orderId, nonce });
  const sig = await hmacSha256Hex(env.MMPAY_SECRET_KEY, `${nonce}.${bodyString}`);
  const hs = await mmPayHandshake(env, orderId, nonce);
  if (!hs.ok || !hs.token) return;
  try {
    await fetch(endpoint, {
      method: "POST",
      body: bodyString,
      headers: {
        Authorization: `Bearer ${env.MMPAY_PUBLISHABLE_KEY}`,
        "X-Mmpay-Btoken": hs.token,
        "X-Mmpay-Nonce": nonce,
        "X-Mmpay-Signature": sig,
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(8e3)
    });
  } catch {
  }
}
async function verifyMmPayWebhook(env, rawBody, nonce, expectedSignature) {
  if (!env.MMPAY_SECRET_KEY || !rawBody || !nonce || !expectedSignature) return false;
  const computed = await hmacSha256Hex(env.MMPAY_SECRET_KEY, `${nonce}.${rawBody}`);
  return timingSafeEqual(computed.toLowerCase(), expectedSignature.trim().toLowerCase());
}
async function handleMmPayWebhook(request, env) {
  if (!isMmPayConfigured(env)) {
    return Response.json({ ok: false, error: "mmpay_not_configured" }, { status: 503 });
  }
  const rawBody = await request.text();
  const nonce = request.headers.get("X-Mmpay-Nonce") || request.headers.get("x-mmpay-nonce") || "";
  const sig = request.headers.get("X-Mmpay-Signature") || request.headers.get("x-mmpay-signature") || "";
  const valid = await verifyMmPayWebhook(env, rawBody, nonce, sig);
  if (!valid) {
    return Response.json({ ok: false, error: "invalid_signature" }, { status: 401 });
  }
  let tx;
  try {
    tx = JSON.parse(rawBody);
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }
  const orderId = (tx.orderId || "").trim();
  if (!orderId) {
    return Response.json({ received: true, ignored: "missing_order_id" }, { status: 200 });
  }
  if (tx.status === "SUCCESS" && tx.condition === "TOUCHED") {
    return Response.json({ received: true, heartbeat: true }, { status: 200 });
  }
  const ref = (tx.transactionRefId || tx.vendorQrRefId || orderId).slice(0, 48);
  const now = nowSec();
  const settings = await getSettings(env);
  const isOffline = settings.admin_online === "0";
  const offlineNote = (settings.offline_note || "").trim() || "\u1019\u1014\u1000\u103A Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A";
  if (orderId.startsWith("ORD-")) {
    const order = await env.DB.prepare("SELECT * FROM bot_orders WHERE order_no = ? LIMIT 1").bind(orderId).first();
    if (!order) {
      return Response.json({ received: true, ignored: "order_not_found" }, { status: 200 });
    }
    if (tx.status === "SUCCESS") {
      if (order.status !== "pending_payment") {
        return Response.json({ received: true, duplicate: true }, { status: 200 });
      }
      if (Number(tx.amount) < order.total_amount) {
        return Response.json({ received: true, ignored: "amount_mismatch" }, { status: 200 });
      }
      await env.DB.prepare(
        "UPDATE bot_orders SET status = 'pending_review', txn_ref = ?, updated_at = ? WHERE id = ? AND status = 'pending_payment'"
      ).bind(`MMQR:${ref}`, now, order.id).run();
      const tail = isOffline ? escHtml(offlineNote) : "Admin \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038 \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A";
      await sendMessage(
        env,
        order.telegram_id,
        `<b>\u2705 \u1004\u103D\u1031\u1015\u1031\u1038\u1001\u103B\u1031\u1019\u103E\u102F \u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u1015\u103C\u102E (Order Confirmed)</b> \u2014 ${tail}

Order: <code>${escHtml(order.order_no)}</code>
Product: ${escHtml(order.product_name)} x${order.quantity}
Paid: <b>${fmtMmk(order.total_amount)}</b> (Auto MMQR)
Ref: <code>${escHtml(ref)}</code>`,
        { inline_keyboard: [[{ text: "My Orders", callback_data: "orders:list:0", style: "primary" }]] }
      );
      await notifyAdminNewOrder(env, order.id);
      return Response.json({ received: true, order: order.order_no, status: "confirmed" }, { status: 200 });
    }
    if (tx.status === "EXPIRED" || tx.status === "CANCELLED" || tx.status === "FAILED") {
      if (order.status === "pending_payment") {
        await env.DB.prepare(
          "UPDATE bot_orders SET status = 'cancelled', updated_at = ? WHERE id = ? AND status = 'pending_payment'"
        ).bind(now, order.id).run();
      }
    }
    return Response.json({ received: true }, { status: 200 });
  }
  if (orderId.startsWith("TOP-")) {
    const top = await env.DB.prepare("SELECT * FROM bot_topups WHERE topup_no = ? LIMIT 1").bind(orderId).first();
    if (!top) {
      return Response.json({ received: true, ignored: "topup_not_found" }, { status: 200 });
    }
    if (tx.status === "SUCCESS") {
      if (top.status !== "pending_payment") {
        return Response.json({ received: true, duplicate: true }, { status: 200 });
      }
      if (Number(tx.amount) < top.amount) {
        return Response.json({ received: true, ignored: "amount_mismatch" }, { status: 200 });
      }
      await Promise.all([
        env.DB.prepare(
          "UPDATE bot_topups SET status = 'approved', txn_ref = ?, updated_at = ? WHERE id = ? AND status = 'pending_payment'"
        ).bind(`MMQR:${ref}`, now, top.id).run(),
        addBalance(env, top.telegram_id, top.amount)
      ]);
      const adminId = (env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim();
      const tasks = [
        sendMessage(
          env,
          top.telegram_id,
          `<b>\u2705 Auto Top-Up \u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u1015\u103C\u102E</b>
ID: <code>${escHtml(top.topup_no)}</code>
Added: <b>+${fmtMmk(top.amount)}</b> (Auto MMQR)
Ref: <code>${escHtml(ref)}</code>`,
          { inline_keyboard: [[{ text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" }]] },
          { message_effect_id: EFFECT_CELEBRATION }
        )
      ];
      if (adminId) {
        tasks.push(
          sendMessage(
            env,
            adminId,
            `<b>Auto MMQR Top-Up</b>
ID: <code>${escHtml(top.topup_no)}</code>
Customer: <code>${top.telegram_id}</code>
Amount: <b>+${fmtMmk(top.amount)}</b>
Ref: <code>${escHtml(ref)}</code>`
          )
        );
      }
      await Promise.all(tasks);
      return Response.json({ received: true, topup: top.topup_no, status: "credited" }, { status: 200 });
    }
  }
  return Response.json({ received: true }, { status: 200 });
}

// src/customer.ts
function isAdmin(env, userId) {
  const adminIds = (env.ADMIN_TELEGRAM_ID || "").split(",").map((s) => s.trim()).filter(Boolean);
  return adminIds.includes(String(userId));
}
function isAdminOffline(settings) {
  return settings.admin_online === "0";
}
function isKpayEnabled(settings) {
  if (settings.kpay_enabled !== void 0) return settings.kpay_enabled !== "0";
  return !isAdminOffline(settings);
}
function isMmqrEnabled(settings) {
  if (settings.mmqr_enabled !== void 0) return settings.mmqr_enabled !== "0";
  return isAdminOffline(settings);
}
function requiresTargetEmail(name, description) {
  const hay = `${name} ${description || ""}`;
  return /\b(invite|own\s*email|your\s*email|your\s*account|personal\s*email|family\s*slot|family\s*invite|upgrade\s*your|add\s*to\s*your)\b/i.test(
    hay
  );
}
function formatNextOnlineCountdown() {
  const mmtMs = Date.now() + 390 * 60 * 1e3;
  const d = new Date(mmtMs);
  const curMins = d.getUTCHours() * 60 + d.getUTCMinutes();
  let remMins = 540 - curMins;
  if (remMins <= 0) remMins += 1440;
  const h = Math.floor(remMins / 60);
  const m = remMins % 60;
  const parts = [];
  if (h > 0) parts.push(`${h} \u1014\u102C\u101B\u102E`);
  if (m > 0 || h === 0) parts.push(`${m} \u1019\u102D\u1014\u1005\u103A`);
  return `\u1014\u1031\u102C\u1000\u103A ${parts.join(" ")} (09:00 AM MMT) \u1010\u103D\u1004\u103A \u1015\u103C\u1014\u103A\u101C\u100A\u103A Online \u1016\u103C\u1005\u103A\u1015\u102B\u1019\u100A\u103A`;
}
function getOfflineNotice(settings) {
  const custom = (settings.offline_note || "").trim();
  const base = custom || "\u1019\u1014\u1000\u103A Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A";
  return `${base}
\u23F0 ${formatNextOnlineCountdown()}`;
}
function mainMenuKeyboard(_admin) {
  const rows = [
    [
      { text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" },
      { text: "\u{1F4E6} Order \u1019\u103B\u102C\u1038", callback_data: "orders:list:0", style: "primary" }
    ],
    [
      { text: "\u{1F4B3} \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A", callback_data: "wallet:home", style: "success" },
      { text: "\u{1F4AC} Support", callback_data: "sup:live", style: "success" }
    ],
    [
      { text: "\u{1F916} AI \u1008\u1031\u1038\u101D\u101A\u103A\u1021\u1000\u103C\u1036\u1015\u1031\u1038 (\u1019\u1031\u1038\u101B\u1014\u103A)", callback_data: "sup:ai", style: "primary" }
    ]
  ];
  return { inline_keyboard: rows };
}
async function ensureChannelJoined(env, userId, settings) {
  const ch = (settings.force_channel || "").trim();
  if (!ch || isAdmin(env, userId)) return true;
  const joined = await checkChannelMember(env, ch, userId);
  if (joined) return true;
  const clean = ch.replace(/^@/, "");
  await sendMessage(
    env,
    userId,
    `Bot \u101E\u102F\u1036\u1038\u101B\u1014\u103A <b>@${escHtml(clean)}</b> Channel \u1000\u102D\u102F \u1021\u101B\u1004\u103A Join \u1015\u1031\u1038\u1015\u102B\u104B`,
    {
      inline_keyboard: [
        [{ text: "Join Channel", url: `https://t.me/${clean}`, style: "primary" }],
        [{ text: "Joined \u2014 Continue", callback_data: "home:menu", style: "success" }]
      ]
    }
  );
  return false;
}
async function showMainMenu(env, user, settings, editMsgId) {
  if (user.state) await setUserState(env, user.telegram_id, null);
  const storeName = settings.store_name || "TM-Tech Store";
  const uname = user.username ? `@${escHtml(user.username)}` : escHtml(user.first_name || "Customer");
  const offlineBanner = isAdminOffline(settings) ? `

\u{1F319} <i>${escHtml(getOfflineNotice(settings))}</i>` : "";
  const text = `<b>${escHtml(storeName)}</b>
<i>Premium Digital Accounts &amp; Subscriptions</i>

Account: ${uname}
ID: <code>${user.telegram_id}</code>
Balance: <b>${fmtMmk(user.balance)}</b>` + offlineBanner + `

\u1021\u1031\u102C\u1000\u103A\u1015\u102B \u1001\u101C\u102F\u1010\u103A\u1019\u103B\u102C\u1038\u1019\u103E \u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1021\u101E\u102F\u1036\u1038\u1015\u103C\u102F\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A`;
  const kb = mainMenuKeyboard(isAdmin(env, user.telegram_id));
  if (editMsgId) {
    await editMessageText(env, user.telegram_id, editMsgId, text, kb);
  } else {
    await sendMessage(env, user.telegram_id, text, kb);
  }
}
async function showCategories(env, chatId, editMsgId) {
  const allProds = await getActiveProducts(env);
  const catMap = /* @__PURE__ */ new Map();
  for (const p of allProds) catMap.set(p.category, (catMap.get(p.category) ?? 0) + 1);
  const rows = {
    results: Array.from(catMap.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([category, cnt]) => ({ category, cnt }))
  };
  if (!rows.results.length) {
    const kb = {
      inline_keyboard: [[{ text: "Back", callback_data: "home:menu", style: "primary" }]]
    };
    const msg = "\u1015\u1005\u1039\u1005\u100A\u103A\u1038\u1005\u102C\u101B\u1004\u103A\u1038 \u1019\u101B\u103E\u102D\u101E\u1031\u1038\u1015\u102B\u104B";
    if (editMsgId) await editMessageText(env, chatId, editMsgId, msg, kb);
    else await sendMessage(env, chatId, msg, kb);
    return;
  }
  const buttons = [];
  for (let i = 0; i < rows.results.length; i += 2) {
    const row = rows.results.slice(i, i + 2).map((c) => ({
      text: `${c.category} (${c.cnt})`,
      callback_data: `shop:cat:${encodeURIComponent(c.category)}:0`,
      style: "primary"
    }));
    buttons.push(row);
  }
  buttons.push([
    { text: "Home", callback_data: "home:menu", style: "primary" }
  ]);
  const text = `<b>Categories</b>

\u101D\u101A\u103A\u101A\u1030\u101C\u102D\u102F\u101E\u1031\u102C \u1021\u1019\u103B\u102D\u102F\u1038\u1021\u1005\u102C\u1038\u1000\u102D\u102F \u1021\u1031\u102C\u1000\u103A\u1019\u103E \u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1015\u102B`;
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, { inline_keyboard: buttons });
  else await sendMessage(env, chatId, text, { inline_keyboard: buttons });
}
async function showCategoryProducts(env, chatId, category, page, editMsgId) {
  const perPage = 8;
  const offset = Math.max(0, page) * perPage;
  const filtered = (await getActiveProducts(env)).filter((p) => p.category === category);
  const hasNext = filtered.length > offset + perPage;
  const items = filtered.slice(offset, offset + perPage);
  const buttons = items.map((p) => [
    {
      text: `${p.name.slice(0, 26)} \xB7 ${Math.round(p.price).toLocaleString("en-US")} Ks (${p.stock})`,
      callback_data: `shop:prod:${p.id}`,
      style: p.stock > 0 ? "success" : "danger"
    }
  ]);
  const nav = [];
  if (page > 0) {
    nav.push({
      text: "Prev",
      callback_data: `shop:cat:${encodeURIComponent(category)}:${page - 1}`
    });
  }
  if (hasNext) {
    nav.push({
      text: "Next",
      callback_data: `shop:cat:${encodeURIComponent(category)}:${page + 1}`
    });
  }
  if (nav.length) buttons.push(nav);
  buttons.push([
    { text: "Categories", callback_data: "shop:cats", style: "primary" },
    { text: "Home", callback_data: "home:menu", style: "primary" }
  ]);
  const text = `<b>${escHtml(category)}</b> (Page ${page + 1})

\u1015\u1005\u1039\u1005\u100A\u103A\u1038\u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1015\u102B`;
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, { inline_keyboard: buttons });
  else await sendMessage(env, chatId, text, { inline_keyboard: buttons });
}
async function showProductDetail(env, chatId, productId, editMsgId, carouselInPlace = false, walletBalance = 0) {
  const allProds = await getActiveProducts(env);
  const p = allProds.find((x) => x.id === productId);
  if (!p) {
    await sendMessage(env, chatId, "\u1024\u1015\u1005\u1039\u1005\u100A\u103A\u1038 \u1019\u101B\u103E\u102D\u1010\u1031\u102C\u1037\u1015\u102B\u104B", {
      inline_keyboard: [[{ text: "Back", callback_data: "shop:cats", style: "primary" }]]
    });
    return;
  }
  const catProds = allProds.filter((x) => x.category === p.category);
  const idx = catProds.findIndex((x) => x.id === p.id);
  const extracted = extractSupplierWarranty({}, p.name, p.description);
  const resolvedWarranty = extracted || (p.warranty && p.warranty !== "24H Warranty" && p.warranty !== "No Warranty" ? p.warranty : "");
  const warrantyLine = resolvedWarranty ? `
Warranty: ${escHtml(resolvedWarranty)}` : "";
  const cleanDesc = cleanDescriptionForDisplay(p.description || "", Boolean(resolvedWarranty));
  const headerPart = `<b>${escHtml(p.name)}</b>
Price: <b>${fmtMmk(p.price)}</b>
Stock: <b>${p.stock}</b>` + warrantyLine;
  const maxDescChars = Math.max(120, 960 - headerPart.length);
  const safeDesc = cleanDesc.length > maxDescChars ? `${cleanDesc.slice(0, maxDescChars - 3).trim()}...` : cleanDesc;
  const text = headerPart + (safeDesc ? `

${escHtml(safeDesc)}` : "");
  const buttons = [];
  if (p.stock > 0 && walletBalance >= p.price) {
    buttons.push([
      {
        text: `\u26A1 Instant Buy (Wallet ${fmtMmk(p.price)})`,
        callback_data: `buy:go:${p.id}:1:wallet`,
        style: "success"
      }
    ]);
  }
  buttons.push([{ text: "Buy Now", callback_data: `buy:qty:${p.id}`, style: "success" }]);
  if (catProds.length > 1 && idx >= 0) {
    const prevProd = catProds[(idx - 1 + catProds.length) % catProds.length];
    const nextProd = catProds[(idx + 1) % catProds.length];
    buttons.push([
      { text: "\u2B05\uFE0F Prev", callback_data: `shop:car:${prevProd.id}`, style: "primary" },
      { text: `${idx + 1}/${catProds.length}`, callback_data: "shop:noop" },
      { text: "Next \u27A1\uFE0F", callback_data: `shop:car:${nextProd.id}`, style: "primary" }
    ]);
  }
  buttons.push([
    { text: "Back", callback_data: `shop:cat:${encodeURIComponent(p.category)}:0`, style: "primary" },
    { text: "Home", callback_data: "home:menu", style: "primary" }
  ]);
  const photoUrl = getOfficialBrandPhotoUrl(p.name, p.category);
  if (photoUrl) {
    if (carouselInPlace && editMsgId) {
      const edited = await editMessageMedia(env, chatId, editMsgId, photoUrl, text, {
        inline_keyboard: buttons
      });
      if (edited) return;
    }
    void sendChatAction(env, chatId, "upload_photo");
    if (editMsgId) void deleteMessage(env, chatId, editMsgId);
    const sent = await sendPhoto(env, chatId, photoUrl, text, { inline_keyboard: buttons });
    if (sent.ok) return;
  }
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, { inline_keyboard: buttons });
  else await sendMessage(env, chatId, text, { inline_keyboard: buttons });
}
async function showQuantityPicker(env, chatId, productId, editMsgId) {
  const p = (await getActiveProducts(env)).find((x) => x.id === productId);
  if (!p || p.stock <= 0) {
    await sendMessage(env, chatId, "Stock \u1019\u101B\u103E\u102D\u1010\u1031\u102C\u1037\u1015\u102B\u104B");
    return;
  }
  await setUserState(env, chatId, { action: "await_qty", productId });
  const text = `<b>${escHtml(p.name)}</b>
Unit Price: <b>${fmtMmk(p.price)}</b> \xB7 Stock: ${p.stock}

\u1021\u101B\u1031\u1021\u1010\u103D\u1000\u103A (Quantity) \u101B\u103D\u1031\u1038\u1015\u102B \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1014\u1036\u1015\u102B\u1010\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B`;
  const kb = {
    inline_keyboard: [
      [
        { text: "1", callback_data: `buy:pay:${p.id}:1:`, style: "primary" },
        { text: "2", callback_data: `buy:pay:${p.id}:2:`, style: "primary" },
        { text: "3", callback_data: `buy:pay:${p.id}:3:`, style: "primary" },
        { text: "5", callback_data: `buy:pay:${p.id}:5:`, style: "primary" }
      ],
      [{ text: "Back", callback_data: `shop:prod:${p.id}`, style: "primary" }]
    ]
  };
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, kb);
  else await sendMessage(env, chatId, text, kb);
}
async function showPaymentChoice(env, user, productId, qty, couponCode, editMsgId) {
  if (user.state) await setUserState(env, user.telegram_id, null);
  const p = (await getActiveProducts(env)).find((x) => x.id === productId);
  if (!p || p.stock < qty) {
    await sendMessage(env, user.telegram_id, `Stock \u1019\u101C\u102F\u1036\u101C\u1031\u102C\u1000\u103A\u1015\u102B (\u101C\u1000\u103A\u1000\u103B\u1014\u103A: ${p?.stock ?? 0})\u104B`);
    return;
  }
  const discount = 0;
  const appliedCode = "";
  void couponCode;
  const settings = await getSettings(env);
  const total = Math.max(0, p.price * qty - discount);
  const offlineCheckoutNote = isAdminOffline(settings) ? `\u{1F319} <i>Admin Offline \u2014 ${escHtml(formatNextOnlineCountdown())}</i>

` : "";
  const text = `<b>Checkout</b>
Product: ${escHtml(p.name)}
Quantity: ${qty}
` + (discount > 0 ? `Coupon (${escHtml(appliedCode)}): -${fmtMmk(discount)}
` : "") + `Total: <b>${fmtMmk(total)}</b>
` + (user.balance >= total ? `Wallet: <b>${fmtMmk(user.balance)} \u2192 ${fmtMmk(user.balance - total)}</b> (\u101D\u101A\u103A\u1015\u103C\u102E\u1038 \u1000\u103B\u1014\u103A\u1019\u100A\u103A)

` : user.balance > 0 ? `Wallet: <b>${fmtMmk(user.balance)} \u2192 0 Ks</b> (Split \u1016\u103C\u1004\u1037\u103A \u1000\u103B\u1014\u103A <b>${fmtMmk(total - user.balance)}</b> \u1015\u1031\u1038\u101B\u1019\u100A\u103A)

` : `Wallet: ${fmtMmk(user.balance)}

`) + offlineCheckoutNote + `\u1004\u103D\u1031\u1001\u103B\u1031\u1014\u100A\u103A\u1038 \u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1015\u102B`;
  const mmqrOn = isMmqrEnabled(settings);
  const kpayOn = isKpayEnabled(settings);
  const directRow = [];
  if (mmqrOn) {
    directRow.push({
      text: "MMQR",
      callback_data: `buy:go:${p.id}:${qty}:mmqr:${appliedCode}`,
      style: "primary"
    });
  }
  if (kpayOn) {
    directRow.push({
      text: "KBZPay",
      callback_data: `buy:go:${p.id}:${qty}:kpay:${appliedCode}`,
      style: "primary"
    });
  }
  const splitRows = [];
  if (user.balance > 0 && user.balance < total) {
    const rem = total - user.balance;
    if (kpayOn) {
      splitRows.push([
        {
          text: `\u{1F4B3} Wallet (${Math.round(user.balance).toLocaleString("en-US")}) + KPay (${Math.round(rem).toLocaleString("en-US")} Ks)`,
          callback_data: `buy:go:${p.id}:${qty}:split_kpay:${appliedCode}`,
          style: "success"
        }
      ]);
    }
    if (mmqrOn) {
      splitRows.push([
        {
          text: `\u{1F4B3} Wallet (${Math.round(user.balance).toLocaleString("en-US")}) + MMQR (${Math.round(rem).toLocaleString("en-US")} Ks)`,
          callback_data: `buy:go:${p.id}:${qty}:split_mmqr:${appliedCode}`,
          style: "success"
        }
      ]);
    }
  }
  const payRows = [
    directRow,
    ...splitRows,
    [
      {
        text: `Pay From Balance (${fmtMmk(user.balance)})`,
        callback_data: `buy:go:${p.id}:${qty}:wallet:${appliedCode}`,
        style: "success"
      }
    ],
    [{ text: "Back", callback_data: `shop:prod:${p.id}`, style: "primary" }]
  ];
  const kb = { inline_keyboard: payRows.filter((r) => r.length > 0) };
  if (editMsgId) await editMessageText(env, user.telegram_id, editMsgId, text, kb);
  else await sendMessage(env, user.telegram_id, text, kb);
}
function evaluateWarrantyWindow(warrantyText, orderCreatedAt) {
  const raw = (warrantyText || "").trim();
  if (!raw) return { status: "unknown", label: "" };
  const low = raw.toLowerCase();
  if (/(no\s*warranty|non[- ]?warranty|none)/.test(low)) {
    return { status: "none", label: "\u26AA No Warranty" };
  }
  if (/(lifetime|permanent)/.test(low)) {
    return { status: "active", label: "\u{1F6E1} Warranty: Lifetime Active" };
  }
  let durSec = 0;
  const hM = low.match(/(\d+)\s*(?:h|hr|hrs|hour|hours)/);
  const dM = low.match(/(\d+)\s*(?:d|day|days)/);
  const wM = low.match(/(\d+)\s*(?:w|wk|wks|week|weeks)/);
  const mM = low.match(/(\d+)\s*(?:m|mo|mos|month|months)/);
  const yM = low.match(/(\d+)\s*(?:y|yr|yrs|year|years)/);
  if (yM) durSec = Number(yM[1]) * 365 * 86400;
  else if (mM) durSec = Number(mM[1]) * 30 * 86400;
  else if (wM) durSec = Number(wM[1]) * 7 * 86400;
  else if (dM) durSec = Number(dM[1]) * 86400;
  else if (hM) durSec = Number(hM[1]) * 3600;
  if (!durSec || durSec <= 0) return { status: "unknown", label: "" };
  const remaining = orderCreatedAt + durSec - nowSec();
  if (remaining <= 0) {
    return { status: "expired", label: "\u26AA Warranty Expired (\u101E\u1000\u103A\u1010\u1019\u103A\u1038\u1000\u102F\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u103C\u102E\u1038)" };
  }
  const remStr = remaining >= 86400 ? `${Math.ceil(remaining / 86400)}d left` : `${Math.max(1, Math.ceil(remaining / 3600))}h left`;
  return { status: "active", label: `\u{1F6E1} Warranty: Active (${remStr})` };
}
var checkoutDebounce = /* @__PURE__ */ new Map();
async function createOrderAndCheckout(env, user, productId, qty, method, couponCode, targetEmail) {
  return withProductStockLock(
    env,
    productId,
    () => createOrderAndCheckoutLocked(env, user, productId, qty, method, couponCode, targetEmail)
  );
}
async function createOrderAndCheckoutLocked(env, user, productId, qty, method, couponCode, targetEmail) {
  const nowMs = Date.now();
  const prevTap = checkoutDebounce.get(user.telegram_id) || 0;
  if (nowMs - prevTap < 3e3) return;
  checkoutDebounce.set(user.telegram_id, nowMs);
  if (checkoutDebounce.size > 500) {
    const oldest = checkoutDebounce.keys().next().value;
    if (oldest !== void 0) checkoutDebounce.delete(oldest);
  }
  const dupCutoff = nowSec() - STOCK_LOCK_SECONDS;
  const existingPending = await env.DB.prepare(
    "SELECT id, order_no, total_amount FROM bot_orders WHERE telegram_id = ? AND product_id = ? AND status = 'pending_payment' AND created_at > ? ORDER BY id DESC LIMIT 1"
  ).bind(user.telegram_id, productId, dupCutoff).first();
  if (existingPending) {
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u26A0\uFE0F \u1004\u103D\u1031\u1019\u101C\u103D\u103E\u1032\u101B\u101E\u1031\u1038\u1010\u1032\u1037 Order \u101B\u103E\u102D\u1014\u1031\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1015\u102B</b>
Order: <code>${escHtml(existingPending.order_no)}</code> (${fmtMmk(existingPending.total_amount)})

\u1012\u102E\u1015\u1005\u1039\u1005\u100A\u103A\u1038\u1021\u1010\u103D\u1000\u103A \u1004\u103D\u1031\u1019\u101C\u103D\u103E\u1032\u101B\u101E\u1031\u1038\u1010\u1032\u1037 Order \u101B\u103E\u102D\u1014\u1031\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1016\u103C\u1005\u103A\u101C\u102D\u102F\u1037 \u1021\u101E\u1005\u103A\u1011\u1015\u103A\u1019\u1016\u103D\u1004\u1037\u103A\u1019\u102E \u1021\u101F\u1031\u102C\u1004\u103A\u1038\u1000\u102D\u102F \u1021\u101B\u1004\u103A\u1005\u1005\u103A\u1006\u1031\u1038 (\u101E\u102D\u102F\u1037) Cancel \u101C\u102F\u1015\u103A\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104B`,
      {
        inline_keyboard: [
          [{ text: `\u{1F4E6} View ${existingPending.order_no}`, callback_data: `orders:view:${existingPending.id}`, style: "primary" }],
          [{ text: `\u274C Cancel Old ${existingPending.order_no}`, callback_data: `ord:cancel:${existingPending.id}`, style: "danger" }]
        ]
      }
    );
    return;
  }
  const isSplit = method === "split_kpay" || method === "split_mmqr";
  const baseMethod = method === "split_kpay" ? "kpay" : method === "split_mmqr" ? "mmqr" : method;
  if (baseMethod === "kpay" || baseMethod === "mmqr") {
    const paySettings = await getSettings(env);
    if (baseMethod === "kpay" && !isKpayEnabled(paySettings)) {
      await sendMessage(env, user.telegram_id, "KBZPay \u1004\u103D\u1031\u1001\u103B\u1031\u1019\u103E\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B \u1010\u1001\u103C\u102C\u1038\u1004\u103D\u1031\u1001\u103B\u1031\u1014\u100A\u103A\u1038 \u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1015\u1031\u1038\u1015\u102B\u104B");
      return;
    }
    if (baseMethod === "mmqr" && !isMmqrEnabled(paySettings)) {
      await sendMessage(env, user.telegram_id, "MMQR \u1004\u103D\u1031\u1001\u103B\u1031\u1019\u103E\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B \u1010\u1001\u103C\u102C\u1038\u1004\u103D\u1031\u1001\u103B\u1031\u1014\u100A\u103A\u1038 \u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1015\u1031\u1038\u1015\u102B\u104B");
      return;
    }
  }
  const [p, reservedQty] = await Promise.all([
    env.DB.prepare("SELECT * FROM bot_products WHERE id = ? AND active = 1").bind(productId).first(),
    getReservedStock(env, productId)
  ]);
  const availableStock = p ? Math.max(0, p.stock - reservedQty) : 0;
  if (!p || availableStock < qty) {
    const lockMsg = p && p.stock >= qty && reservedQty > 0 ? "\u23F3 \u1024\u1015\u1005\u1039\u1005\u100A\u103A\u1038\u104F \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 Stock \u1000\u102D\u102F \u1010\u1001\u103C\u102C\u1038 Customer \u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1014\u1031\u1006\u1032 (\u1041\u1045 \u1019\u102D\u1014\u1005\u103A Lock) \u1016\u103C\u1005\u103A\u1015\u102B\u101E\u100A\u103A\u104B \u1041\u1045 \u1019\u102D\u1014\u1005\u103A\u1021\u1010\u103D\u1004\u103A\u1038 \u1004\u103D\u1031\u1019\u101C\u103D\u103E\u1032\u1016\u103C\u1005\u103A\u1015\u102B\u1000 \u1021\u101C\u102D\u102F\u1021\u101C\u103B\u1031\u102C\u1000\u103A \u1015\u103C\u1014\u103A\u1016\u103D\u1004\u1037\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B" : "Stock \u1019\u101C\u102F\u1036\u101C\u1031\u102C\u1000\u103A\u1010\u1031\u102C\u1037\u1015\u102B\u104B";
    await sendMessage(env, user.telegram_id, lockMsg);
    return;
  }
  const discount = 0;
  const validCoupon = null;
  void couponCode;
  const total = Math.max(0, p.price * qty - discount);
  const costTotal = p.cost_mmk * qty;
  const orderNo = genCode("ORD");
  const now = nowSec();
  if (method === "wallet") {
    const ok = await atomicDeductBalance(env, user.telegram_id, total);
    if (!ok) {
      const sfSettings = await getSettings(env);
      const shortfall = Math.max(1e3, Math.ceil(Math.max(0, total - user.balance) / 1e3) * 1e3);
      const sfRows = [];
      if (isKpayEnabled(sfSettings)) {
        sfRows.push([
          {
            text: `\u26A1 Top Up Exact ${fmtMmk(shortfall)} (KPay)`,
            callback_data: `wallet:amt:kpay:${shortfall}`,
            style: "success"
          }
        ]);
      }
      if (isMmqrEnabled(sfSettings)) {
        sfRows.push([
          {
            text: `\u26A1 Top Up Exact ${fmtMmk(shortfall)} (MMQR)`,
            callback_data: `wallet:amt:mmqr:${shortfall}`,
            style: "success"
          }
        ]);
      }
      sfRows.push([{ text: "Top Up Wallet", callback_data: "wallet:home", style: "primary" }]);
      sfRows.push([{ text: "Back", callback_data: `buy:pay:${p.id}:${qty}:${couponCode}`, style: "primary" }]);
      await sendMessage(
        env,
        user.telegram_id,
        `Wallet Balance \u1019\u101C\u102F\u1036\u101C\u1031\u102C\u1000\u103A\u1015\u102B\u104B
\u101C\u102D\u102F\u1021\u1015\u103A\u1004\u103D\u1031: <b>${fmtMmk(total)}</b> | \u101C\u1000\u103A\u1000\u103B\u1014\u103A: <b>${fmtMmk(user.balance)}</b>
\u1011\u1015\u103A\u1016\u103C\u100A\u1037\u103A\u101B\u1014\u103A\u101C\u102D\u102F\u1004\u103D\u1031: <b>${fmtMmk(shortfall)}</b>`,
        { inline_keyboard: sfRows }
      );
      return;
    }
    if (validCoupon) {
      await env.DB.prepare("UPDATE bot_coupons SET used_count = used_count + 1 WHERE code = ?").bind(validCoupon).run();
    }
    const res2 = await env.DB.prepare(
      `INSERT INTO bot_orders
        (order_no, telegram_id, username, product_id, product_name, quantity, unit_price, discount_amount, coupon_code, total_amount, cost_total, payment_method, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'wallet', 'pending_review', ?, ?)`
    ).bind(
      orderNo,
      user.telegram_id,
      user.username,
      p.id,
      p.name,
      qty,
      p.price,
      discount,
      validCoupon,
      total,
      costTotal,
      now,
      now
    ).run();
    const orderId2 = Number(res2.meta?.last_row_id);
    if (targetEmail) await saveOrderTargetEmail(env, orderId2, targetEmail);
    if (targetEmail) await saveOrderTargetEmail(env, orderId2, targetEmail);
    const settings2 = await getSettings(env);
    const deliveryTail = isAdminOffline(settings2) ? escHtml(getOfflineNotice(settings2)) : `Admin \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038 \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A`;
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u2705 \u1004\u103D\u1031\u1015\u1031\u1038\u1001\u103B\u1031\u1019\u103E\u102F \u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u1015\u103C\u102E (Order Confirmed)</b> \u2014 ${deliveryTail}

Order: <code>${orderNo}</code>
Product: ${escHtml(p.name)} x${qty}
Paid: <b>${fmtMmk(total)}</b>`,
      { inline_keyboard: [[{ text: "My Orders", callback_data: "orders:list:0", style: "primary" }]] }
    );
    await notifyAdminNewOrder(env, orderId2);
    return;
  }
  if (validCoupon) {
    await env.DB.prepare("UPDATE bot_coupons SET used_count = used_count + 1 WHERE code = ?").bind(validCoupon).run();
  }
  let walletUsed = 0;
  let storedMethod = baseMethod;
  if (isSplit) {
    walletUsed = Math.min(Math.max(0, Math.floor(user.balance)), Math.max(0, total - 100));
    if (walletUsed <= 0) {
      await sendMessage(env, user.telegram_id, "Wallet \u101C\u1000\u103A\u1000\u103B\u1014\u103A\u1004\u103D\u1031 \u1019\u101C\u102F\u1036\u101C\u1031\u102C\u1000\u103A\u1015\u102B\u104B");
      return;
    }
    const deducted = await atomicDeductBalance(env, user.telegram_id, walletUsed);
    if (!deducted) {
      await sendMessage(env, user.telegram_id, "Wallet \u101C\u1000\u103A\u1000\u103B\u1014\u103A\u1004\u103D\u1031 \u1019\u101C\u102F\u1036\u101C\u1031\u102C\u1000\u103A\u1010\u1031\u102C\u1037\u1015\u102B\u104B \u1011\u1015\u103A\u1019\u1036\u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1015\u1031\u1038\u1015\u102B\u104B");
      return;
    }
    storedMethod = `split_${baseMethod}:${walletUsed}`;
  }
  const dueAmount = Math.max(0, total - walletUsed);
  const res = await env.DB.prepare(
    `INSERT INTO bot_orders
      (order_no, telegram_id, username, product_id, product_name, quantity, unit_price, discount_amount, coupon_code, total_amount, cost_total, payment_method, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment', ?, ?)`
  ).bind(
    orderNo,
    user.telegram_id,
    user.username,
    p.id,
    p.name,
    qty,
    p.price,
    discount,
    validCoupon,
    total,
    costTotal,
    storedMethod,
    now,
    now
  ).run();
  const orderId = Number(res.meta?.last_row_id);
  const kb = {
    inline_keyboard: [[{ text: "Cancel Order", callback_data: `ord:cancel:${orderId}`, style: "danger" }]]
  };
  void sendChatAction(env, user.telegram_id, "upload_photo");
  if (baseMethod === "mmqr" && isMmPayConfigured(env)) {
    const mm = await createMmPayQr(env, {
      orderId: orderNo,
      amount: dueAmount,
      callbackUrl: getMmPayCallbackUrl(),
      customMessage: `${p.name} x${qty}`.slice(0, 120),
      items: [{ name: p.name.slice(0, 80), amount: dueAmount, quantity: 1 }]
    });
    if (mm.ok && mm.qrImageUrl) {
      await setUserState(env, user.telegram_id, null);
      const autoCaption = `<b>Order: <code>${orderNo}</code></b>${mm.isSandbox ? " [SANDBOX]" : ""}
Product: ${escHtml(p.name)} x${qty}
` + (walletUsed > 0 ? `Wallet Paid: <b>-${fmtMmk(walletUsed)}</b>
` : "") + `Amount to pay: <b>${fmtMmk(dueAmount)}</b>
Timer: <b>15 mins</b>

MMQR \u1000\u102D\u102F Scan \u1016\u1010\u103A\u1015\u103C\u102E\u1038 \u1004\u103D\u1031\u1001\u103B\u1031\u1015\u102B (\u1015\u102F\u1036\u1000\u102D\u102F\u1014\u103E\u102D\u1015\u103A\u104D Save / Download QR \u101C\u102F\u1015\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A)\u104B
\u1004\u103D\u1031\u101D\u1004\u103A\u1015\u103C\u102E\u1038\u1010\u102C\u1014\u1032\u1037 Auto \u1021\u1010\u100A\u103A\u1015\u103C\u102F\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A (\u1015\u103C\u1031\u1005\u102C\u1015\u102D\u102F\u1037\u1005\u101B\u102C \u1019\u101C\u102D\u102F\u1015\u102B)\u104B

<i>Payment powered by myanmyanpay</i>`;
      const autoKb = {
        inline_keyboard: [
          [{ text: "\u{1F504} Check Payment Status", callback_data: `ord:chk:${orderId}`, style: "primary" }],
          [{ text: "Cancel Order", callback_data: `ord:cancel:${orderId}`, style: "danger" }]
        ]
      };
      const sent = await sendPhoto(env, user.telegram_id, mm.qrImageUrl, autoCaption, autoKb);
      if (sent.ok) return;
    }
  }
  const [settings] = await Promise.all([
    getSettings(env),
    setUserState(env, user.telegram_id, { action: "await_order_slip", orderId })
  ]);
  const qrFileId = baseMethod === "mmqr" ? settings.mmqr_file_id : settings.kpay_qr_file_id;
  const accName = baseMethod === "mmqr" ? settings.mmqr_name : settings.kpay_name;
  const phone = settings.kpay_phone || "09xxxxxxxxx";
  const copyRow = [];
  if (baseMethod === "kpay" && phone && phone !== "09xxxxxxxxx") {
    const pb = copyBtn("\u{1F4F1} Copy KPay No.", phone, "primary");
    if (pb) copyRow.push(pb);
  }
  const ab = copyBtn("\u{1F4B0} Copy Amount", String(dueAmount), "primary");
  if (ab) copyRow.push(ab);
  const manualKb = {
    inline_keyboard: [
      ...copyRow.length ? [copyRow] : [],
      [{ text: "Cancel Order", callback_data: `ord:cancel:${orderId}`, style: "danger" }]
    ]
  };
  const caption = `<b>Order: <code>${orderNo}</code></b>
Product: ${escHtml(p.name)}
Quantity: ${qty}
` + (walletUsed > 0 ? `Total: ${fmtMmk(total)} \xB7 Wallet Paid: <b>-${fmtMmk(walletUsed)}</b>
` : "") + `Amount to send: <b><code>${dueAmount}</code> MMK</b>

Method: ${baseMethod === "mmqr" ? "MMQR" : "KBZPay"}
Name: ${escHtml(accName || "Set via /admin")}
` + (baseMethod === "kpay" ? `Phone: <code>${escHtml(phone)}</code>
` : "") + `
\u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1015\u103C\u102E\u1038\u1015\u102B\u1000 \u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1014\u103E\u1004\u1037\u103A \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B`;
  if (qrFileId) {
    await sendPhoto(env, user.telegram_id, qrFileId, caption, manualKb);
  } else {
    await sendMessage(env, user.telegram_id, caption, manualKb);
  }
}
async function notifyAdminNewOrder(env, orderId, exactPhotoDup, forwardedSlip = false) {
  const order = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(orderId).first();
  if (!order) return;
  const adminId = (env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim();
  if (!adminId) return;
  const prodMeta = await env.DB.prepare(
    `SELECT s.name AS source_name, p.source_price_usd
     FROM bot_products p
     LEFT JOIN bot_sources s ON p.source_id = s.id
     WHERE p.id = ?`
  ).bind(order.product_id).first();
  const supplierLabel = prodMeta?.source_name ? escHtml(prodMeta.source_name) : "Manual / Pre-Stock";
  const profit = Math.max(0, order.total_amount - order.cost_total);
  const uname = order.username ? `@${escHtml(order.username)}` : `ID ${order.telegram_id}`;
  const sp = parseSplitMethod(order.payment_method);
  const dueAmt = sp.isSplit ? Math.max(0, order.total_amount - sp.walletUsed) : order.total_amount;
  const methodLabel = sp.isSplit ? `Split: Wallet ${fmtMmk(sp.walletUsed)} + ${sp.baseMethod === "mmqr" ? "MMQR" : "KBZPay"} ${fmtMmk(dueAmt)}` : order.payment_method === "wallet" ? "Wallet (Paid)" : order.payment_method === "mmqr" ? "MMQR" : "KBZPay";
  const [aiCheck, bankSmsLine] = await Promise.all([
    order.slip_file_id ? analyzePaymentSlip(env, order.slip_file_id, dueAmt, "order", order.id) : Promise.resolve(null),
    order.payment_method !== "wallet" && order.txn_ref ? verifyAgainstBankSms(env, dueAmt, order.txn_ref, order.order_no) : Promise.resolve("")
  ]);
  let caption = `<b>New Order: ${escHtml(order.order_no)}</b>
Customer: ${uname} (<code>${order.telegram_id}</code>)
Product: <b>${escHtml(order.product_name)}</b> x${order.quantity}
Supplier: <b>${supplierLabel}</b>
Total: <b>${fmtMmk(order.total_amount)}</b> (${methodLabel})
Cost: ${fmtMmk(order.cost_total)} \xB7 Profit: <b>+${fmtMmk(profit)}</b>` + (order.txn_ref ? `
Ref: <code>${escHtml(order.txn_ref)}</code>` : "") + bankSmsLine + (aiCheck?.summaryHtml || "");
  const targetEmail = await getOrderTargetEmail(env, order.id);
  if (targetEmail) {
    caption += `
\u{1F4E7} Target Email: <code>${escHtml(targetEmail)}</code>`;
  }
  if (forwardedSlip) {
    caption = `\u26A0\uFE0F <b>FORWARDED PHOTO:</b> \u1010\u1001\u103C\u102C\u1038 Chat \u1019\u103E Forward \u101C\u102F\u1015\u103A\u1015\u102D\u102F\u1037\u1011\u102C\u1038\u101E\u1031\u102C \u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036\u1016\u103C\u1005\u103A\u1015\u102B\u101E\u100A\u103A!
` + caption;
  }
  if (exactPhotoDup?.isDuplicate) {
    caption = `\u{1F6A8} <b>EXACT SAME PHOTO (${escHtml(exactPhotoDup.prevRef || "USED")})</b>
` + caption;
  }
  const emailCopyRow = targetEmail ? copyBtn("\u{1F4CB} Copy Email", targetEmail, "primary") : null;
  const kb = {
    inline_keyboard: [
      ...emailCopyRow ? [[emailCopyRow]] : [],
      [
        { text: "Approve", callback_data: `adm:ord:ok:${order.id}`, style: "success" },
        { text: "Reject", callback_data: `adm:ord:no:${order.id}`, style: "danger" }
      ]
    ]
  };
  const sent = order.slip_file_id ? await sendPhoto(env, adminId, order.slip_file_id, caption, kb) : await sendMessage(env, adminId, caption, kb);
  if (sent.messageId) {
    await env.DB.prepare("UPDATE bot_orders SET admin_msg_id = ? WHERE id = ?").bind(sent.messageId, order.id).run();
  }
}
async function showOrderHistory(env, chatId, page, editMsgId) {
  const perPage = 8;
  const offset = Math.max(0, page) * perPage;
  const rows = await env.DB.prepare(
    "SELECT * FROM bot_orders WHERE telegram_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?"
  ).bind(chatId, perPage + 1, offset).all();
  const hasNext = rows.results.length > perPage;
  const items = rows.results.slice(0, perPage);
  if (!items.length) {
    const kb = {
      inline_keyboard: [
        [{ text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" }],
        [{ text: "Home", callback_data: "home:menu", style: "primary" }]
      ]
    };
    const msg = "Order \u1019\u103E\u1010\u103A\u1010\u1019\u103A\u1038 \u1019\u101B\u103E\u102D\u101E\u1031\u1038\u1015\u102B\u104B";
    if (editMsgId) await editMessageText(env, chatId, editMsgId, msg, kb);
    else await sendMessage(env, chatId, msg, kb);
    return;
  }
  const tag = (s) => s === "delivered" ? "[OK]" : s === "rejected" || s === "cancelled" ? "[X]" : "[..]";
  const buttons = items.map((o) => [
    {
      text: `${tag(o.status)} ${o.order_no} \xB7 ${o.product_name.slice(0, 22)}`,
      callback_data: `orders:view:${o.id}`
    }
  ]);
  const nav = [];
  if (page > 0) nav.push({ text: "Prev", callback_data: `orders:list:${page - 1}` });
  if (hasNext) nav.push({ text: "Next", callback_data: `orders:list:${page + 1}` });
  if (nav.length) buttons.push(nav);
  buttons.push([{ text: "\u{1F6E1} My Warranties", callback_data: "wty:hist", style: "primary" }]);
  buttons.push([{ text: "Home", callback_data: "home:menu", style: "primary" }]);
  const text = `<b>My Orders</b>

\u1021\u101E\u1031\u1038\u1005\u102D\u1010\u103A\u1000\u103C\u100A\u1037\u103A\u101B\u1014\u103A Order \u1000\u102D\u102F \u1014\u103E\u102D\u1015\u103A\u1015\u102B`;
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, { inline_keyboard: buttons });
  else await sendMessage(env, chatId, text, { inline_keyboard: buttons });
}
async function showOrderDetail(env, chatId, orderId, editMsgId) {
  const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ? AND telegram_id = ?").bind(orderId, chatId).first();
  if (!o) return;
  const [prod, wtyClaim] = await Promise.all([
    env.DB.prepare("SELECT warranty, usage_guide FROM bot_products WHERE id = ?").bind(o.product_id).first(),
    o.status === "delivered" || o.status === "refunded" ? getWarrantyClaim(env, o.id) : Promise.resolve(null)
  ]);
  const progressBar = o.status === "pending_payment" ? "\u{1F7E2} Ordered \u2192 \u{1F7E1} Payment \u2192 \u2B1C Review \u2192 \u2B1C Done" : o.status === "pending_review" ? "\u{1F7E2} Ordered \u2192 \u{1F7E2} Paid \u2192 \u{1F7E1} Reviewing \u2192 \u2B1C Done" : o.status === "approved" ? "\u{1F7E2} Ordered \u2192 \u{1F7E2} Paid \u2192 \u{1F7E2} Approved \u2192 \u{1F7E1} Delivering" : o.status === "delivered" ? "\u{1F7E2} Ordered \u2192 \u{1F7E2} Paid \u2192 \u{1F7E2} Verified \u2192 \u2705 Done" : o.status === "refunded" ? "\u{1F4B8} Refunded to Wallet" : o.status === "rejected" ? "\u{1F534} Payment Rejected" : "\u26AA Cancelled";
  let text = `<b>${escHtml(o.order_no)}</b>
Product: ${escHtml(o.product_name)} x${o.quantity}
Total: <b>${fmtMmk(o.total_amount)}</b>
` + (o.txn_ref ? `Ref: <code>${escHtml(o.txn_ref)}</code>
` : "") + `Status: <b>${escHtml(o.status.toUpperCase())}</b>
\u{1F552} ${fmtMmtDateTimeWithAge(o.created_at)}
\u{1F4CA} ${progressBar}`;
  if (wtyClaim) {
    text += `
\u{1F4CC} Warranty Status: <b>${formatWarrantyBadge(wtyClaim.status)}</b>`;
    if (wtyClaim.note && wtyClaim.status === "rejected") {
      text += `
<i>Reason: ${escHtml(wtyClaim.note)}</i>`;
    }
  }
  const wtyWin = o.status === "delivered" ? evaluateWarrantyWindow(prod?.warranty, o.created_at) : { status: "unknown", label: "" };
  if (wtyWin.label) {
    text += `
${wtyWin.label}`;
  }
  if (o.delivered_key) {
    text += `

<b>Account / Key (Tap to Reveal \u{1F512}):</b>
${formatProtectedKeyHtml(o.delivered_key)}`;
    if (prod?.warranty) text += `

Warranty: ${escHtml(prod.warranty)}`;
    if (prod?.usage_guide) text += `

<b>\u1021\u101E\u102F\u1036\u1038\u1015\u103C\u102F\u1014\u100A\u103A\u1038:</b>
${escHtml(prod.usage_guide)}`;
  } else if (o.reject_reason) {
    text += `

Reason: ${escHtml(o.reject_reason)}`;
  } else if (o.status === "pending_payment") {
    const remSec = o.created_at + STOCK_LOCK_SECONDS - nowSec();
    if (remSec > 0) {
      const remMins = Math.max(1, Math.ceil(remSec / 60));
      text += `

\u23F3 <b>\u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1001\u103B\u102D\u1014\u103A: ${remMins} \u1019\u102D\u1014\u1005\u103A \u1000\u103B\u1014\u103A\u1015\u102B\u101E\u1031\u1038\u101E\u100A\u103A</b> (\u1019\u101C\u103D\u103E\u1032\u1019\u102D\u1015\u102B\u1000 \u1021\u101C\u102D\u102F\u1021\u101C\u103B\u1031\u102C\u1000\u103A Cancel \u1016\u103C\u1005\u103A\u101E\u103D\u102C\u1038\u1015\u102B\u1019\u100A\u103A)`;
    } else {
      text += `

\u26AA \u1004\u103D\u1031\u101C\u103D\u103E\u1032\u101E\u1000\u103A\u1010\u1019\u103A\u1038 (15 \u1019\u102D\u1014\u1005\u103A) \u1000\u102F\u1014\u103A\u1006\u102F\u1036\u1038\u101E\u103D\u102C\u1038\u1015\u102B\u1015\u103C\u102E \u2014 \u1011\u1015\u103A\u101D\u101A\u103A\u101C\u102D\u102F\u1015\u102B\u1000 \u1021\u101E\u1005\u103A\u1015\u103C\u1014\u103A\u1010\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104B`;
    }
  } else if (o.status === "pending_review" || o.status === "approved") {
    const settings = await getSettings(env);
    text += isAdminOffline(settings) ? `

\u{1F319} ${escHtml(getOfflineNotice(settings))}` : `

\u23F3 Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038 \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B`;
  }
  const kbRows = [];
  if (o.delivered_key) {
    kbRows.push(...buildCredentialCopyRows(o.delivered_key, o.order_no));
    if (extractTotpSecret(o.delivered_key)) {
      kbRows.push([{ text: "\u{1F510} Get 2FA Code", callback_data: `ord:2fa:${o.id}`, style: "primary" }]);
    }
  } else {
    const ob = copyBtn("\u{1F516} Copy Order ID", o.order_no, "primary");
    if (ob) kbRows.push([ob]);
  }
  if (o.txn_ref) {
    const txBtn = copyBtn("\u{1F4CB} Copy TxID", o.txn_ref, "primary");
    if (txBtn) kbRows.push([txBtn]);
  }
  const summaryCopyText = `${o.order_no} | ${o.product_name} x${o.quantity} | ${fmtMmk(o.total_amount)} | ${o.status.toUpperCase()}`;
  const sumBtn = copyBtn("\u{1F4CB} Copy Order Summary", summaryCopyText, "primary");
  if (sumBtn) kbRows.push([sumBtn]);
  if (o.status === "delivered") {
    kbRows.push([
      { text: "\u{1F916} AI Setup & Login \u1021\u1000\u1030\u1021\u100A\u102E", callback_data: `ord:aitutor:${o.id}`, style: "primary" }
    ]);
    if (wtyClaim?.status === "reviewing") {
      kbRows.push([
        { text: "\u{1F7E1} Warranty \u1005\u1005\u103A\u1006\u1031\u1038\u1014\u1031\u1006\u1032...", callback_data: `wty:start:${o.id}`, style: "primary" }
      ]);
    } else if (wtyWin.status !== "expired" && wtyWin.status !== "none") {
      kbRows.push([
        { text: "\u{1F6E0} Warranty / \u1015\u103C\u103F\u1014\u102C\u1010\u1004\u103A\u101B\u1014\u103A", callback_data: `wty:start:${o.id}`, style: "danger" }
      ]);
    }
  }
  if (o.status === "pending_payment" || o.status === "pending_review" || o.status === "approved") {
    kbRows.push([{ text: "\u{1F504} Refresh Status", callback_data: `ord:ref:${o.id}`, style: "primary" }]);
  }
  if (o.status === "rejected" && o.payment_method !== "wallet" && !parseSplitMethod(o.payment_method).isSplit) {
    kbRows.push([{ text: "\u{1F4F8} \u1015\u103C\u1031\u1005\u102C\u1015\u103C\u1014\u103A\u1010\u1004\u103A\u1019\u100A\u103A", callback_data: `ord:reslip:${o.id}`, style: "success" }]);
  }
  kbRows.push([{ text: "\u{1F4AC} \u1012\u102E Order \u1021\u1010\u103D\u1000\u103A Support \u1019\u1031\u1038\u1019\u100A\u103A", callback_data: `sup:ord:${o.id}`, style: "primary" }]);
  kbRows.push([{ text: "Back to Orders", callback_data: "orders:list:0", style: "primary" }]);
  kbRows.push([{ text: "Home", callback_data: "home:menu", style: "primary" }]);
  const kb = { inline_keyboard: kbRows };
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, kb);
  else await sendMessage(env, chatId, text, kb);
}
async function showWalletHome(env, user, editMsgId) {
  const [settings, pendingTop] = await Promise.all([
    getSettings(env),
    env.DB.prepare(
      "SELECT topup_no, amount, status FROM bot_topups WHERE telegram_id = ? AND status IN ('pending_review', 'pending_payment') ORDER BY id DESC LIMIT 1"
    ).bind(user.telegram_id).first()
  ]);
  const mmqrOn = isMmqrEnabled(settings);
  const kpayOn = isKpayEnabled(settings);
  const topupRow = [];
  if (mmqrOn) topupRow.push({ text: "Top Up (MMQR)", callback_data: "wallet:topup:mmqr", style: "success" });
  if (kpayOn) topupRow.push({ text: "Top Up (KBZPay)", callback_data: "wallet:topup:kpay", style: "primary" });
  const pendingLine = pendingTop ? `
\u23F3 Pending Top-Up: <code>${escHtml(pendingTop.topup_no)}</code> (<b>+${fmtMmk(pendingTop.amount)}</b> \xB7 ${pendingTop.status === "pending_review" ? "Reviewing" : "Awaiting Payment"})` : "";
  const text = `<b>Wallet</b>
ID: <code>${user.telegram_id}</code>
Balance: <b>${fmtMmk(user.balance)}</b>` + pendingLine + (!topupRow.length ? `

<i>\u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u1005\u1014\u1005\u103A \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B</i>` : "");
  const rows = [];
  if (topupRow.length) rows.push(topupRow);
  rows.push([{ text: "Home", callback_data: "home:menu", style: "primary" }]);
  const kb = { inline_keyboard: rows };
  if (editMsgId) await editMessageText(env, user.telegram_id, editMsgId, text, kb);
  else await sendMessage(env, user.telegram_id, text, kb);
}
async function handleSearchQuery(env, chatId, keyword) {
  const q = keyword.trim();
  if (!q) {
    await sendMessage(env, chatId, "\u101B\u103E\u102C\u1001\u103B\u1004\u103A\u1010\u1032\u1037 Product \u1014\u102C\u1019\u100A\u103A \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1025\u1015\u1019\u102C: <code>canva</code>)");
    return;
  }
  const ql = q.toLowerCase();
  const matched = (await getActiveProducts(env)).filter(
    (p) => p.name.toLowerCase().includes(ql) || p.category.toLowerCase().includes(ql) || (p.description || "").toLowerCase().includes(ql)
  ).slice(0, 12);
  const rows = { results: matched };
  if (!rows.results.length) {
    await sendMessage(env, chatId, `"<b>${escHtml(q)}</b>" \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B`, {
      inline_keyboard: [
        [{ text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" }],
        [{ text: "Home", callback_data: "home:menu", style: "primary" }]
      ]
    });
    return;
  }
  const buttons = rows.results.map((p) => [
    {
      text: `${p.name.slice(0, 28)} \xB7 ${Math.round(p.price).toLocaleString("en-US")} Ks`,
      callback_data: `shop:prod:${p.id}`,
      style: p.stock > 0 ? "success" : "danger"
    }
  ]);
  buttons.push([{ text: "Home", callback_data: "home:menu", style: "primary" }]);
  await sendMessage(
    env,
    chatId,
    `<b>Search: ${escHtml(q)}</b> (${rows.results.length})`,
    { inline_keyboard: buttons }
  );
}
async function handleCustomerCallback(env, cb, user, settings) {
  const data = cb.data || "";
  const msgId = cb.message?.message_id;
  if (data === "home:menu") {
    if (!await ensureChannelJoined(env, user.telegram_id, settings)) return true;
    await showMainMenu(env, user, settings, msgId);
    return true;
  }
  if (data === "shop:cats") {
    if (!await ensureChannelJoined(env, user.telegram_id, settings)) return true;
    await showCategories(env, user.telegram_id, msgId);
    return true;
  }
  if (data.startsWith("shop:cat:")) {
    const parts = data.split(":");
    const cat = decodeURIComponent(parts[2] || "");
    const page = Number(parts[3] || 0);
    await showCategoryProducts(env, user.telegram_id, cat, page, msgId);
    return true;
  }
  if (data === "shop:noop") {
    return true;
  }
  if (data.startsWith("shop:car:")) {
    const pid = Number(data.split(":")[2]);
    await showProductDetail(env, user.telegram_id, pid, msgId, true, user.balance);
    return true;
  }
  if (data.startsWith("shop:prod:")) {
    const pid = Number(data.split(":")[2]);
    await showProductDetail(env, user.telegram_id, pid, msgId, false, user.balance);
    return true;
  }
  if (data === "shop:search") {
    await setUserState(env, user.telegram_id, { action: "await_search" });
    await sendMessage(
      env,
      user.telegram_id,
      "\u101B\u103E\u102C\u1001\u103B\u1004\u103A\u1010\u1032\u1037 Product \u1014\u102C\u1019\u100A\u103A \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1025\u1015\u1019\u102C: <code>gpt</code>, <code>canva</code>):",
      { inline_keyboard: [[{ text: "Cancel", callback_data: "home:menu", style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("buy:qty:")) {
    const pid = Number(data.split(":")[2]);
    await showQuantityPicker(env, user.telegram_id, pid, msgId);
    return true;
  }
  if (data.startsWith("buy:pay:")) {
    const parts = data.split(":");
    const pid = Number(parts[2]);
    const qty = Math.max(1, Number(parts[3] || 1));
    const cpn = parts[4] || "";
    await showPaymentChoice(env, user, pid, qty, cpn, msgId);
    return true;
  }
  if (data.startsWith("buy:go:")) {
    const parts = data.split(":");
    const pid = Number(parts[2]);
    const qty = Math.max(1, Number(parts[3] || 1));
    const method = parts[4] || "kpay";
    const cpn = parts[5] || "";
    const prodMeta = await env.DB.prepare("SELECT name, description FROM bot_products WHERE id = ?").bind(pid).first();
    if (prodMeta && requiresTargetEmail(prodMeta.name, prodMeta.description)) {
      const [savedEmail] = await Promise.all([
        getLastUserTargetEmail(env, user.telegram_id),
        setUserState(env, user.telegram_id, {
          action: "await_target_email",
          productId: pid,
          qty,
          method
        })
      ]);
      const emailKb = [];
      if (savedEmail) {
        emailKb.push([
          { text: `\u2705 Use ${savedEmail.slice(0, 32)}`, callback_data: "buy:usemail", style: "success" }
        ]);
      }
      emailKb.push([{ text: "Cancel", callback_data: "home:menu", style: "danger" }]);
      await sendMessage(
        env,
        user.telegram_id,
        `<b>\u{1F4E7} Invite / Account Email \u1011\u100A\u1037\u103A\u1015\u1031\u1038\u1015\u102B</b>
Product: <b>${escHtml(prodMeta.name)}</b>

` + (savedEmail ? `\u1021\u101B\u1004\u103A\u101E\u102D\u1019\u103A\u1038\u1011\u102C\u1038\u1010\u1032\u1037 Email \u1000\u102D\u102F \u1001\u101C\u102F\u1010\u103A\u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 \u1010\u1014\u103A\u1038\u101E\u102F\u1036\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A (\u101E\u102D\u102F\u1037) Email \u1021\u101E\u1005\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:` : `Plan \u1011\u100A\u1037\u103A\u1015\u1031\u1038\u101B\u1019\u101A\u1037\u103A \u101E\u1004\u1037\u103A\u1000\u102D\u102F\u101A\u103A\u1015\u102D\u102F\u1004\u103A Gmail / Email \u101C\u102D\u1015\u103A\u1005\u102C\u1000\u102D\u102F \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`),
        { inline_keyboard: emailKb }
      );
      return true;
    }
    await createOrderAndCheckout(env, user, pid, qty, method, cpn);
    return true;
  }
  if (data.startsWith("ord:reslip:")) {
    const oid = Number(data.split(":")[2]);
    const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ? AND telegram_id = ?").bind(oid, user.telegram_id).first();
    if (!o || o.status !== "rejected" || o.payment_method === "wallet" || parseSplitMethod(o.payment_method).isSplit) {
      await sendMessage(env, user.telegram_id, "\u1012\u102E Order \u1000\u102D\u102F \u1015\u103C\u1031\u1005\u102C\u1015\u103C\u1014\u103A\u1010\u1004\u103A\u104D \u1019\u101B\u1010\u1031\u102C\u1037\u1015\u102B\u104B");
      return true;
    }
    const now = nowSec();
    await Promise.all([
      env.DB.prepare(
        "UPDATE bot_orders SET status = 'pending_payment', reject_reason = NULL, created_at = ?, updated_at = ? WHERE id = ?"
      ).bind(now, now, o.id).run(),
      setUserState(env, user.telegram_id, { action: "await_order_slip", orderId: o.id })
    ]);
    const amtBtn = copyBtn("\u{1F4CB} Copy Amount", String(o.total_amount), "primary");
    const reslipKb = [];
    if (amtBtn) reslipKb.push([amtBtn]);
    reslipKb.push([{ text: "Cancel", callback_data: `ord:cancel:${o.id}`, style: "danger" }]);
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u{1F4F8} \u1015\u103C\u1031\u1005\u102C\u1015\u103C\u1014\u103A\u1010\u1004\u103A\u101B\u1014\u103A (${escHtml(o.order_no)})</b>
Product: ${escHtml(o.product_name)} x${o.quantity}
Total: <b>${fmtMmk(o.total_amount)}</b>

\u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1015\u103C\u102E\u1038\u1000\u103C\u1031\u102C\u1004\u103A\u1038 <b>\u1019\u1030\u101B\u1004\u103A\u1038 Slip \u1015\u102F\u1036 (HD)</b> \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A <b>Transaction ID \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038</b> \u1000\u102D\u102F \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`,
      { inline_keyboard: reslipKb }
    );
    return true;
  }
  if (data.startsWith("ord:chk:")) {
    const oid = Number(data.split(":")[2]);
    const o = await env.DB.prepare("SELECT id, order_no, status FROM bot_orders WHERE id = ? AND telegram_id = ?").bind(oid, user.telegram_id).first();
    if (!o) {
      await sendMessage(env, user.telegram_id, "Order \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
      return true;
    }
    if (o.status === "pending_payment") {
      await sendMessage(
        env,
        user.telegram_id,
        `\u23F3 <b>${escHtml(o.order_no)}</b> \u1004\u103D\u1031\u101D\u1004\u103A\u1000\u103C\u1031\u102C\u1004\u103A\u1038 \u1021\u1010\u100A\u103A\u1015\u103C\u102F\u1001\u103B\u1000\u103A \u1019\u101B\u1031\u102C\u1000\u103A\u101E\u1031\u1038\u1015\u102B\u104B
MMQR \u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1015\u103C\u102E\u1038\u1015\u103C\u102E\u1006\u102D\u102F\u101B\u1004\u103A \u1005\u1000\u1039\u1000\u1014\u1037\u103A\u1015\u102D\u102F\u1004\u103A\u1038\u1005\u1031\u102C\u1004\u1037\u103A\u1015\u103C\u102E\u1038 \u1011\u1015\u103A\u1005\u1005\u103A\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104B`,
        {
          inline_keyboard: [
            [{ text: "\u{1F504} \u1011\u1015\u103A\u1005\u1005\u103A\u1019\u100A\u103A", callback_data: `ord:chk:${o.id}`, style: "primary" }],
            [{ text: "My Orders", callback_data: "orders:list:0", style: "primary" }]
          ]
        }
      );
      return true;
    }
    await showOrderDetail(env, user.telegram_id, o.id);
    return true;
  }
  if (data.startsWith("top:chk:")) {
    const topupNo = (data.split(":")[2] || "").trim().toUpperCase();
    const t = await env.DB.prepare("SELECT topup_no, amount, status FROM bot_topups WHERE topup_no = ? AND telegram_id = ?").bind(topupNo, user.telegram_id).first();
    if (!t) {
      await sendMessage(env, user.telegram_id, "Top-Up \u1019\u103E\u1010\u103A\u1010\u1019\u103A\u1038 \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
      return true;
    }
    if (t.status === "approved") {
      await sendMessage(
        env,
        user.telegram_id,
        `\u2705 <b>Top-Up \u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u1015\u103C\u102E!</b>
ID: <code>${escHtml(t.topup_no)}</code>
Amount: <b>+${fmtMmk(t.amount)}</b>
Wallet Balance: <b>${fmtMmk(user.balance)}</b>`,
        { inline_keyboard: [[{ text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "success" }]] }
      );
      return true;
    }
    if (t.status === "pending_payment") {
      await sendMessage(
        env,
        user.telegram_id,
        `\u23F3 <b>${escHtml(t.topup_no)}</b> \u1004\u103D\u1031\u101D\u1004\u103A\u1000\u103C\u1031\u102C\u1004\u103A\u1038 \u1021\u1010\u100A\u103A\u1015\u103C\u102F\u1001\u103B\u1000\u103A \u1019\u101B\u1031\u102C\u1000\u103A\u101E\u1031\u1038\u1015\u102B\u104B
MMQR \u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1015\u103C\u102E\u1038\u1015\u103C\u102E\u1006\u102D\u102F\u101B\u1004\u103A \u1005\u1000\u1039\u1000\u1014\u1037\u103A\u1015\u102D\u102F\u1004\u103A\u1038\u1005\u1031\u102C\u1004\u1037\u103A\u1015\u103C\u102E\u1038 \u1011\u1015\u103A\u1005\u1005\u103A\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104B`,
        {
          inline_keyboard: [
            [{ text: "\u{1F504} \u1011\u1015\u103A\u1005\u1005\u103A\u1019\u100A\u103A", callback_data: `top:chk:${t.topup_no}`, style: "primary" }],
            [{ text: "Home", callback_data: "home:menu", style: "primary" }]
          ]
        }
      );
      return true;
    }
    await sendMessage(
      env,
      user.telegram_id,
      `\u{1F4CC} Top-Up <code>${escHtml(t.topup_no)}</code> Status: <b>${escHtml(t.status.toUpperCase())}</b>`
    );
    return true;
  }
  if (data.startsWith("ord:refok:")) {
    const parts = data.split(":");
    const oid = Number(parts[2]);
    const ref = (parts[3] || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    const st = parseUserState(user.state);
    if (!st || st.action !== "await_order_slip" || st.orderId !== oid || !ref) {
      await sendMessage(env, user.telegram_id, "\u1012\u102E Order \u1015\u103C\u1031\u1005\u102C\u1000\u102D\u102F \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u101E\u102C\u1038 (\u101E\u102D\u102F\u1037) \u101E\u1000\u103A\u1010\u1019\u103A\u1038\u1000\u102F\u1014\u103A\u101E\u103D\u102C\u1038\u1015\u102B\u1015\u103C\u102E\u104B");
      return true;
    }
    await finalizeOrderSlipSubmission(env, user, settings, oid, st.slipFileId, st.slipUniqueId, ref, Boolean(st.forwardedSlip));
    return true;
  }
  if (data.startsWith("top:refok:")) {
    const ref = (data.split(":")[2] || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    const st = parseUserState(user.state);
    if (!st || st.action !== "await_topup_slip" || !ref) {
      await sendMessage(env, user.telegram_id, "\u1012\u102E Top-Up \u1015\u103C\u1031\u1005\u102C\u1000\u102D\u102F \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u101E\u102C\u1038 (\u101E\u102D\u102F\u1037) \u101E\u1000\u103A\u1010\u1019\u103A\u1038\u1000\u102F\u1014\u103A\u101E\u103D\u102C\u1038\u1015\u102B\u1015\u103C\u102E\u104B");
      return true;
    }
    await finalizeTopupSlipSubmission(env, user, settings, st.amount, st.method, st.slipFileId, st.slipUniqueId, ref, Boolean(st.forwardedSlip));
    return true;
  }
  if (data === "buy:usemail") {
    const rawState = user.state ? JSON.parse(user.state) : null;
    if (!rawState || rawState.action !== "await_target_email") {
      await showMainMenu(env, user, settings, msgId);
      return true;
    }
    const savedEmail = await getLastUserTargetEmail(env, user.telegram_id);
    if (!savedEmail) {
      await sendMessage(env, user.telegram_id, "\u101E\u102D\u1019\u103A\u1038\u1011\u102C\u1038\u1010\u1032\u1037 Email \u1019\u1010\u103D\u1031\u1037\u1015\u102B \u2014 Email \u1021\u101E\u1005\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:");
      return true;
    }
    await setUserState(env, user.telegram_id, null);
    await createOrderAndCheckout(env, user, rawState.productId, rawState.qty, rawState.method, "", savedEmail);
    return true;
  }
  if (data.startsWith("ord:cancel:")) {
    const oid = Number(data.split(":")[2]);
    const ord = await env.DB.prepare(
      "SELECT order_no, payment_method FROM bot_orders WHERE id = ? AND telegram_id = ? AND status = 'pending_payment'"
    ).bind(oid, user.telegram_id).first();
    await env.DB.prepare(
      "UPDATE bot_orders SET status = 'cancelled', updated_at = ? WHERE id = ? AND telegram_id = ? AND status = 'pending_payment'"
    ).bind(nowSec(), oid, user.telegram_id).run();
    if (ord) {
      const sp = parseSplitMethod(ord.payment_method);
      if (sp.isSplit && sp.walletUsed > 0) {
        await addBalance(env, user.telegram_id, sp.walletUsed);
        await sendMessage(
          env,
          user.telegram_id,
          `Order <code>${escHtml(ord.order_no)}</code> Cancel \u101C\u102F\u1015\u103A\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B Wallet Refund: <b>+${fmtMmk(sp.walletUsed)}</b>`
        );
      }
      if (sp.baseMethod === "mmqr" && isMmPayConfigured(env)) {
        await cancelMmPayOrder(env, ord.order_no);
      }
    }
    await setUserState(env, user.telegram_id, null);
    await showMainMenu(env, user, settings);
    return true;
  }
  if (data.startsWith("orders:list:")) {
    const page = Number(data.split(":")[2] || 0);
    await showOrderHistory(env, user.telegram_id, page, msgId);
    return true;
  }
  if (data.startsWith("ord:aitutor:")) {
    const oid = Number(data.split(":")[2]);
    const o = await env.DB.prepare("SELECT id, order_no, product_name, status FROM bot_orders WHERE id = ? AND telegram_id = ?").bind(oid, user.telegram_id).first();
    if (!o || o.status !== "delivered") {
      await sendMessage(env, user.telegram_id, "Delivered \u1016\u103C\u1005\u103A\u1015\u103C\u102E\u1038\u101E\u102C\u1038 Order \u1019\u103B\u102C\u1038\u1021\u1010\u103D\u1000\u103A\u101E\u102C AI Setup \u1021\u1000\u1030\u1021\u100A\u102E \u101E\u102F\u1036\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B");
      return true;
    }
    await setUserState(env, user.telegram_id, { action: "ai_setup_tutor", orderId: o.id });
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u{1F916} AI Setup & Login \u1021\u1000\u1030\u1021\u100A\u102E (${escHtml(o.order_no)})</b>
Product: <b>${escHtml(o.product_name)}</b>

Login \u101D\u1004\u103A\u1014\u100A\u103A\u1038\u104A 2FA \u1011\u100A\u1037\u103A\u1014\u100A\u103A\u1038 \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1000\u103C\u102F\u1036\u1014\u1031\u101B\u1010\u1032\u1037 Error \u1005\u102C / Screenshot \u1015\u102F\u1036\u1000\u102D\u102F \u1015\u102D\u102F\u1037\u1019\u1031\u1038\u101C\u102D\u102F\u1000\u103A\u1015\u102B \u2014 \u1019\u103C\u1014\u103A\u1019\u102C\u101C\u102D\u102F \u1021\u1006\u1004\u1037\u103A\u101C\u102D\u102F\u1000\u103A \u1016\u103C\u1031\u101B\u103E\u1004\u103A\u1038\u1015\u103C\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A:`,
      {
        inline_keyboard: [
          [{ text: "\u{1F4E6} Back to Order", callback_data: `orders:view:${o.id}`, style: "primary" }],
          [{ text: "\u{1F4AC} Admin Support", callback_data: `sup:ord:${o.id}`, style: "primary" }]
        ]
      }
    );
    return true;
  }
  if (data.startsWith("orders:view:") || data.startsWith("ord:ref:")) {
    const oid = Number(data.split(":")[2]);
    await showOrderDetail(env, user.telegram_id, oid, msgId);
    return true;
  }
  if (data === "wty:hist") {
    await ensureWarrantyClaimsTable(env);
    const rows = await env.DB.prepare(
      `SELECT w.order_id, w.status, w.note, w.updated_at, o.order_no, o.product_name
       FROM bot_warranty_claims w
       LEFT JOIN bot_orders o ON o.id = w.order_id
       WHERE w.telegram_id = ?
       ORDER BY w.updated_at DESC
       LIMIT 8`
    ).bind(user.telegram_id).all();
    if (!rows.results.length) {
      const emptyKb = {
        inline_keyboard: [
          [{ text: "Back to Orders", callback_data: "orders:list:0", style: "primary" }],
          [{ text: "Home", callback_data: "home:menu", style: "primary" }]
        ]
      };
      const emptyMsg = "\u{1F6E1} <b>My Warranties</b>\n\n\u101E\u1004\u1037\u103A\u1019\u103E\u102C Warranty Claim \u1019\u103E\u1010\u103A\u1010\u1019\u103A\u1038 \u1019\u101B\u103E\u102D\u101E\u1031\u1038\u1015\u102B\u104B";
      if (msgId) await editMessageText(env, user.telegram_id, msgId, emptyMsg, emptyKb);
      else await sendMessage(env, user.telegram_id, emptyMsg, emptyKb);
      return true;
    }
    const lines = rows.results.map((w) => {
      const ono = escHtml(w.order_no || `#${w.order_id}`);
      const pname = escHtml((w.product_name || "Product").slice(0, 28));
      const badge = formatWarrantyBadge(w.status);
      const noteLine = w.note ? `
   <i>Note: ${escHtml(w.note.slice(0, 120))}</i>` : "";
      return `\u2022 <code>${ono}</code> \u2014 ${pname}
   ${badge} \xB7 \u{1F552} ${fmtMmtDateTimeWithAge(w.updated_at)}${noteLine}`;
    });
    const btns = rows.results.map((w) => {
      const icon = w.status === "reviewing" ? "\u{1F7E1}" : w.status === "replaced" ? "\u2705" : w.status === "refunded" ? "\u{1F4B8}" : "\u274C";
      return [
        {
          text: `${icon} ${w.order_no || `#${w.order_id}`} \xB7 ${(w.product_name || "Order").slice(0, 20)}`,
          callback_data: `orders:view:${w.order_id}`,
          style: w.status === "reviewing" ? "primary" : w.status === "rejected" ? "danger" : "success"
        }
      ];
    });
    btns.push([{ text: "Back to Orders", callback_data: "orders:list:0", style: "primary" }]);
    btns.push([{ text: "Home", callback_data: "home:menu", style: "primary" }]);
    const text = `\u{1F6E1} <b>My Warranties (\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 ${rows.results.length} \u1001\u102F)</b>

` + lines.join("\n\n") + `

\u1021\u101E\u1031\u1038\u1005\u102D\u1010\u103A\u1000\u103C\u100A\u1037\u103A\u101B\u1014\u103A Order \u1000\u102D\u102F \u1014\u103E\u102D\u1015\u103A\u1015\u102B:`;
    const kb = { inline_keyboard: btns };
    if (msgId) await editMessageText(env, user.telegram_id, msgId, text, kb);
    else await sendMessage(env, user.telegram_id, text, kb);
    return true;
  }
  if (data === "wallet:home") {
    await showWalletHome(env, user, msgId);
    return true;
  }
  if (data.startsWith("top:reslip:")) {
    const tid = Number(data.split(":")[2]);
    const top = await env.DB.prepare("SELECT * FROM bot_topups WHERE id = ? AND telegram_id = ?").bind(tid, user.telegram_id).first();
    if (!top || top.status !== "rejected") {
      await sendMessage(env, user.telegram_id, "\u1012\u102E Top-Up \u1000\u102D\u102F \u1015\u103C\u1031\u1005\u102C\u1015\u103C\u1014\u103A\u1010\u1004\u103A\u104D \u1019\u101B\u1010\u1031\u102C\u1037\u1015\u102B\u104B");
      return true;
    }
    const method = top.payment_method === "mmqr" ? "mmqr" : "kpay";
    await setUserState(env, user.telegram_id, { action: "await_topup_slip", amount: top.amount, method });
    const amtBtn = copyBtn("\u{1F4CB} Copy Amount", String(top.amount), "primary");
    const rKb = [];
    if (amtBtn) rKb.push([amtBtn]);
    rKb.push([{ text: "Cancel", callback_data: "wallet:home", style: "danger" }]);
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u{1F4F8} Top-Up \u1015\u103C\u1031\u1005\u102C\u1015\u103C\u1014\u103A\u1010\u1004\u103A\u101B\u1014\u103A (${escHtml(top.topup_no)})</b>
Amount: <b>${fmtMmk(top.amount)}</b> (${method === "mmqr" ? "MMQR" : "KBZPay"})

\u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1015\u103C\u102E\u1038\u1000\u103C\u1031\u102C\u1004\u103A\u1038 <b>\u1019\u1030\u101B\u1004\u103A\u1038 Slip \u1015\u102F\u1036 (HD)</b> \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A <b>Transaction ID \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038</b> \u1000\u102D\u102F \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`,
      { inline_keyboard: rKb }
    );
    return true;
  }
  if (data.startsWith("wallet:topup:")) {
    const method = data.split(":")[2];
    if (method === "kpay" && !isKpayEnabled(settings)) {
      await sendMessage(env, user.telegram_id, "KBZPay \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u1019\u103E\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B");
      return true;
    }
    if (method === "mmqr" && !isMmqrEnabled(settings)) {
      await sendMessage(env, user.telegram_id, "MMQR \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u1019\u103E\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B");
      return true;
    }
    await setUserState(env, user.telegram_id, { action: "await_topup_amount", method });
    await sendMessage(
      env,
      user.telegram_id,
      "\u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u1019\u100A\u1037\u103A \u1015\u1019\u102C\u100F (MMK) \u101B\u103D\u1031\u1038\u1015\u102B \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:",
      {
        inline_keyboard: [
          [
            { text: "10,000", callback_data: `wallet:amt:${method}:10000` },
            { text: "30,000", callback_data: `wallet:amt:${method}:30000` }
          ],
          [
            { text: "50,000", callback_data: `wallet:amt:${method}:50000` },
            { text: "100,000", callback_data: `wallet:amt:${method}:100000` }
          ],
          [{ text: "Back", callback_data: "wallet:home" }]
        ]
      }
    );
    return true;
  }
  if (data.startsWith("wallet:amt:")) {
    const parts = data.split(":");
    const method = parts[2];
    const amount = Number(parts[3] || 0);
    await sendTopupPaymentScreen(env, user, method, amount, settings);
    return true;
  }
  if (data === "sup:ai:clear") {
    await clearAiHistory(env, user.telegram_id);
    await setUserState(env, user.telegram_id, { action: "ai_chat" });
    await sendMessage(
      env,
      user.telegram_id,
      "\u{1F9F9} <b>\u1005\u1000\u102C\u1038\u101D\u102D\u102F\u1004\u103A\u1038\u1021\u101E\u1005\u103A \u1005\u1010\u1004\u103A\u101C\u102D\u102F\u1000\u103A\u1015\u102B\u1015\u103C\u102E!</b>\nTM-Tech Digital Store \u1014\u1032\u1037\u1015\u1010\u103A\u101E\u1000\u103A\u1015\u103C\u102E\u1038 \u1018\u102C\u1019\u1006\u102D\u102F \u1019\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A \u2014",
      {
        inline_keyboard: [
          [
            { text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" },
            { text: "Home", callback_data: "home:menu", style: "primary" }
          ]
        ]
      }
    );
    return true;
  }
  if (data === "sup:ai") {
    if (settings.ai_enabled === "0") {
      await sendMessage(env, user.telegram_id, "AI Support \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B Admin \u1006\u102E \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1019\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B");
      return true;
    }
    await setUserState(env, user.telegram_id, { action: "ai_chat" });
    await sendMessage(
      env,
      user.telegram_id,
      "<b>\u{1F916} TM-Tech AI Assistant</b>\nTM-Tech Digital Store \u1014\u1032\u1037\u1015\u1010\u103A\u101E\u1000\u103A\u1015\u103C\u102E\u1038 Product \u1008\u1031\u1038\u1014\u103E\u102F\u1014\u103A\u1038\u104A \u1014\u103E\u102D\u102F\u1004\u103A\u1038\u101A\u103E\u1009\u103A\u1001\u103B\u1000\u103A\u104A \u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1014\u100A\u103A\u1038\u104A Warranty\u104A Order \u1021\u1001\u103C\u1031\u1021\u1014\u1031 \u1018\u102C\u1019\u1006\u102D\u102F ChatGPT / Gemini \u101C\u102D\u102F \u1021\u1015\u103C\u1014\u103A\u1021\u101C\u103E\u1014\u103A \u101B\u102D\u102F\u1000\u103A\u1019\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A \u2014",
      {
        inline_keyboard: [
          [
            { text: "\u{1F9F9} New Chat", callback_data: "sup:ai:clear", style: "primary" },
            { text: "\u{1F4AC} Admin Support", callback_data: "sup:live", style: "success" }
          ],
          [{ text: "Home", callback_data: "home:menu", style: "primary" }]
        ]
      }
    );
    return true;
  }
  if (data === "sup:live") {
    await ensureSupportTicketsTable(env);
    const [openTkt] = await Promise.all([
      env.DB.prepare(
        "SELECT id, updated_at FROM bot_support_tickets WHERE telegram_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1"
      ).bind(user.telegram_id).first(),
      setUserState(env, user.telegram_id, { action: "live_chat" })
    ]);
    const adminUname = (settings.admin_username || "").replace(/^@/, "");
    const kb = {
      inline_keyboard: [
        [
          { text: "\u{1F916} AI \u1008\u1031\u1038\u101D\u101A\u103A\u1021\u1000\u103C\u1036\u1015\u1031\u1038 / FAQ", callback_data: "sup:ai", style: "success" }
        ],
        [
          { text: "\u{1F4B3} \u1004\u103D\u1031\u101C\u103D\u103E\u1032 / Top-Up", callback_data: "sup:topic:pay", style: "primary" },
          { text: "\u{1F511} Login / 2FA", callback_data: "sup:topic:login", style: "primary" }
        ],
        [
          { text: "\u{1F4E6} Order \u1000\u103C\u102C\u1014\u1031", callback_data: "sup:topic:ord", style: "primary" },
          { text: "\u{1F4AC} \u1021\u1001\u103C\u102C\u1038\u1019\u1031\u1038\u101B\u1014\u103A", callback_data: "sup:topic:other", style: "primary" }
        ],
        ...openTkt ? [[{ text: `\u2705 \u1015\u103C\u1031\u101C\u100A\u103A\u101E\u103D\u102C\u1038\u1015\u102B\u1015\u103C\u102E (Close #${openTkt.id})`, callback_data: `sup:close:${openTkt.id}`, style: "success" }]] : [],
        [{ text: "\u{1F4DC} My Tickets", callback_data: "sup:hist", style: "primary" }],
        ...adminUname ? [[{ text: `@${adminUname}`, url: `https://t.me/${adminUname}` }]] : [],
        [{ text: "Home", callback_data: "home:menu", style: "primary" }]
      ]
    };
    const activeBanner = openTkt ? `
\u{1F3AB} <b>Active Ticket #${openTkt.id} (Open)</b> \xB7 \u{1F552} ${fmtMmtDateTimeWithAge(openTkt.updated_at)}
<i>Admin \u1015\u103C\u1014\u103A\u1016\u103C\u1031\u1015\u1031\u1038\u1016\u102D\u102F\u1037 \u1005\u1031\u102C\u1004\u1037\u103A\u1006\u102D\u102F\u1004\u103A\u1038\u1014\u1031\u1006\u1032\u1015\u102B \u2014 \u1011\u1015\u103A\u1015\u103C\u1031\u102C\u1005\u101B\u102C\u101B\u103E\u102D\u101B\u1004\u103A \u1021\u1031\u102C\u1000\u103A\u1019\u103E\u102C \u1005\u102C/\u1015\u102F\u1036 \u1015\u102D\u102F\u1037\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A (Ticket #${openTkt.id} \u1011\u1032 \u1015\u1031\u102B\u1004\u103A\u1038\u1011\u100A\u1037\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A)\u104B</i>
` : "";
    const offlineSupBanner = isAdminOffline(settings) ? `
\u{1F319} <i>Admin Offline \u2014 ${escHtml(formatNextOnlineCountdown())}</i>
` : "";
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u{1F4AC} Admin Live Support</b>${activeBanner}${offlineSupBanner}
\u1001\u1031\u102B\u1004\u103A\u1038\u1005\u1009\u103A\u101B\u103D\u1031\u1038\u1015\u102B (\u101E\u102D\u102F\u1037) \u1019\u1031\u1038\u1001\u103B\u1004\u103A\u1010\u1032\u1037\u1005\u102C/\u1015\u102F\u1036 \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`,
      kb
    );
    return true;
  }
  if (data === "sup:hist") {
    await ensureSupportTicketsTable(env);
    const rows = await env.DB.prepare(
      "SELECT id, status, message_text, created_at, updated_at FROM bot_support_tickets WHERE telegram_id = ? ORDER BY id DESC LIMIT 5"
    ).bind(user.telegram_id).all();
    if (!rows.results.length) {
      const emptyKb = {
        inline_keyboard: [
          [{ text: "\u{1F4AC} Support", callback_data: "sup:live", style: "success" }],
          [{ text: "Home", callback_data: "home:menu", style: "primary" }]
        ]
      };
      if (msgId) await editMessageText(env, user.telegram_id, msgId, "\u{1F4DC} <b>My Tickets</b>\n\n\u101E\u1004\u1037\u103A\u1019\u103E\u102C Support Ticket \u1019\u103E\u1010\u103A\u1010\u1019\u103A\u1038 \u1019\u101B\u103E\u102D\u101E\u1031\u1038\u1015\u102B\u104B", emptyKb);
      else await sendMessage(env, user.telegram_id, "\u{1F4DC} <b>My Tickets</b>\n\n\u101E\u1004\u1037\u103A\u1019\u103E\u102C Support Ticket \u1019\u103E\u1010\u103A\u1010\u1019\u103A\u1038 \u1019\u101B\u103E\u102D\u101E\u1031\u1038\u1015\u102B\u104B", emptyKb);
      return true;
    }
    const btns = rows.results.map((t) => {
      const icon = t.status === "open" ? "\u{1F7E1}" : "\u2705";
      const preview = (t.message_text || "[Photo]").replace(/\s+/g, " ").slice(0, 26);
      return [
        {
          text: `${icon} #${t.id} \xB7 ${preview}`,
          callback_data: `sup:view:${t.id}`,
          style: t.status === "open" ? "primary" : "success"
        }
      ];
    });
    btns.push([{ text: "\u{1F4AC} Support Menu", callback_data: "sup:live", style: "primary" }]);
    btns.push([{ text: "Home", callback_data: "home:menu", style: "primary" }]);
    const histText = `\u{1F4DC} <b>My Tickets (\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 ${rows.results.length} \u1001\u102F)</b>

\u1021\u101E\u1031\u1038\u1005\u102D\u1010\u103A\u1014\u1032\u1037 Admin \u1015\u103C\u1014\u103A\u1005\u102C\u1019\u103B\u102C\u1038 \u1000\u103C\u100A\u1037\u103A\u101B\u1014\u103A \u1014\u103E\u102D\u1015\u103A\u1015\u102B:`;
    const histKb = { inline_keyboard: btns };
    if (msgId) await editMessageText(env, user.telegram_id, msgId, histText, histKb);
    else await sendMessage(env, user.telegram_id, histText, histKb);
    return true;
  }
  if (data.startsWith("sup:view:")) {
    await ensureSupportTicketsTable(env);
    const tid = Number(data.split(":")[2]);
    const t = await env.DB.prepare(
      "SELECT * FROM bot_support_tickets WHERE id = ? AND telegram_id = ?"
    ).bind(tid, user.telegram_id).first();
    if (!t) {
      await sendMessage(env, user.telegram_id, "Ticket \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
      return true;
    }
    const badge = t.status === "open" ? "\u{1F7E1} OPEN" : "\u2705 RESOLVED";
    const body = `<b>\u{1F3AB} Ticket #${t.id}</b> (${badge})
\u{1F552} ${fmtMmtDateTimeWithAge(t.updated_at)}

${escHtml((t.message_text || "[Photo]").slice(0, 2500))}`;
    const vRows = [];
    if (t.status === "open") {
      vRows.push([{ text: `\u2705 \u1015\u103C\u1031\u101C\u100A\u103A\u101E\u103D\u102C\u1038\u1015\u102B\u1015\u103C\u102E (Close #${t.id})`, callback_data: `sup:close:${t.id}`, style: "success" }]);
    }
    vRows.push([{ text: "\u{1F4DC} Back to My Tickets", callback_data: "sup:hist", style: "primary" }]);
    vRows.push([{ text: "\u{1F4AC} Support Menu", callback_data: "sup:live", style: "primary" }]);
    const vKb = { inline_keyboard: vRows };
    if (msgId) await editMessageText(env, user.telegram_id, msgId, body, vKb);
    else await sendMessage(env, user.telegram_id, body, vKb);
    return true;
  }
  if (data.startsWith("sup:ord:")) {
    const oid = Number(data.split(":")[2]);
    const o = await env.DB.prepare("SELECT order_no, product_name FROM bot_orders WHERE id = ? AND telegram_id = ?").bind(oid, user.telegram_id).first();
    const label = o ? `\u{1F4E6} ${o.order_no}` : "\u{1F4E6} Order Support";
    await setUserState(env, user.telegram_id, { action: "live_chat", topic: label });
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u{1F4AC} Order Support (${escHtml(o?.order_no || `#${oid}`)})</b>
` + (o?.product_name ? `Product: <b>${escHtml(o.product_name)}</b>

` : "\n") + `\u1012\u102E Order \u1014\u1032\u1037\u1015\u1010\u103A\u101E\u1000\u103A\u1015\u103C\u102E\u1038 \u1019\u1031\u1038\u1001\u103B\u1004\u103A\u1010\u1032\u1037\u1005\u102C \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1015\u102F\u1036 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B \u2014 Order ID \u1000\u102D\u102F \u1021\u101C\u102D\u102F\u1021\u101C\u103B\u1031\u102C\u1000\u103A \u1010\u103D\u1032\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: `orders:view:${oid}`, style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("sup:close:")) {
    const tid = Number(data.split(":")[2]);
    await ensureSupportTicketsTable(env);
    await Promise.all([
      env.DB.prepare("UPDATE bot_support_tickets SET status = 'resolved', updated_at = ? WHERE id = ? AND telegram_id = ?").bind(nowSec(), tid, user.telegram_id).run(),
      setUserState(env, user.telegram_id, null)
    ]);
    await sendMessage(
      env,
      user.telegram_id,
      `\u2705 Ticket #${tid} \u1000\u102D\u102F \u1015\u102D\u1010\u103A\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B \u1014\u1031\u102C\u1000\u103A\u1011\u1015\u103A\u1021\u1000\u1030\u1021\u100A\u102E\u101C\u102D\u102F\u101B\u1004\u103A \u1021\u1001\u103B\u102D\u1014\u103A\u1019\u101B\u103D\u1031\u1038 \u1006\u1000\u103A\u101E\u103D\u101A\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A\u1001\u1004\u103A\u1017\u103B\u102C\u104B`,
      { inline_keyboard: [[{ text: "Home", callback_data: "home:menu", style: "primary" }]] }
    );
    return true;
  }
  if (data.startsWith("sup:topic:")) {
    const code = data.split(":")[2] || "other";
    const topicMap = {
      pay: "\u{1F4B3} Payment",
      login: "\u{1F511} Login",
      ord: "\u{1F4E6} Delivery",
      other: "\u{1F4AC} General"
    };
    const topicLabel = topicMap[code] || "\u{1F4AC} General";
    await setUserState(env, user.telegram_id, { action: "live_chat", topic: topicLabel });
    await sendMessage(
      env,
      user.telegram_id,
      `<b>[${escHtml(topicLabel)}]</b>
\u1019\u1031\u1038\u1001\u103B\u1004\u103A\u1010\u1032\u1037\u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u1021\u101B\u102C \u1005\u102C \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1015\u102F\u1036 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B (Order ID \u101B\u103E\u102D\u101B\u1004\u103A \u1011\u100A\u1037\u103A\u101B\u1031\u1038\u1015\u1031\u1038\u1015\u102B):`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "home:menu", style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("ord:2fa:")) {
    const parts = data.split(":");
    const oid = Number(parts[2]);
    const inPlace = parts[3] === "edit" && Boolean(msgId);
    const ord = await env.DB.prepare(
      "SELECT id, order_no, product_name, delivered_key FROM bot_orders WHERE id = ? AND telegram_id = ?"
    ).bind(oid, user.telegram_id).first();
    if (!ord || !ord.delivered_key) {
      await sendMessage(env, user.telegram_id, "\u1012\u102E Order \u1019\u103E\u102C 2FA Key \u1019\u101B\u103E\u102D\u1015\u102B\u104B");
      return true;
    }
    const secret = extractTotpSecret(ord.delivered_key);
    if (!secret) {
      await sendMessage(
        env,
        user.telegram_id,
        "\u1012\u102E Order \u1011\u1032\u1019\u103E\u102C TOTP 2FA Secret Key \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B Email OTP Link \u1015\u1031\u1038\u1011\u102C\u1038\u1010\u102C\u1006\u102D\u102F\u101B\u1004\u103A \u1019\u1030\u101B\u1004\u103A\u1038 Link \u1000\u1014\u1031 \u1016\u103D\u1004\u1037\u103A\u101A\u1030\u1015\u1031\u1038\u1015\u102B\u104B"
      );
      return true;
    }
    const totp = await generateTotp(secret);
    if (!totp) {
      await sendMessage(env, user.telegram_id, "2FA Code \u1011\u102F\u1010\u103A\u1019\u101B\u1015\u102B \u2014 Key Format \u1000\u102D\u102F \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u1031\u1038\u1015\u102B\u104B");
      return true;
    }
    const protectOn = settings.protect_delivery !== "0";
    const text = `<b>\u{1F510} 2FA Login Code \u2014 ${escHtml(ord.order_no)}</b>
Product: ${escHtml(ord.product_name)}

Code: <b><code>${totp.code}</code></b>
\u23F3 \u101E\u1000\u103A\u1010\u1019\u103A\u1038: <b>${totp.remainingSec} \u1005\u1000\u1039\u1000\u1014\u1037\u103A</b> \u1000\u103B\u1014\u103A\u1015\u102B\u101E\u1031\u1038\u101E\u100A\u103A`;
    const copyRow = copyBtn("\u{1F4CB} Copy 2FA Code", totp.code, "success");
    const kb = {
      inline_keyboard: [
        ...copyRow ? [[copyRow]] : [],
        [{ text: "\u{1F504} Refresh Code", callback_data: `ord:2fa:${ord.id}:edit`, style: "primary" }],
        [{ text: "Back to Orders", callback_data: "orders:list:0", style: "primary" }]
      ]
    };
    if (inPlace) {
      await editMessageText(env, user.telegram_id, msgId, text, kb);
    } else {
      await sendMessage(
        env,
        user.telegram_id,
        text,
        kb,
        protectOn ? { protect_content: true } : void 0
      );
    }
    return true;
  }
  if (data.startsWith("wty:start:")) {
    const oid = Number(data.split(":")[2]);
    const ord = await env.DB.prepare(
      "SELECT * FROM bot_orders WHERE id = ? AND telegram_id = ? AND status = 'delivered'"
    ).bind(oid, user.telegram_id).first();
    if (!ord) {
      await sendMessage(env, user.telegram_id, "Delivered \u1016\u103C\u1005\u103A\u1015\u103C\u102E\u1038\u101E\u102C\u1038 Order \u1019\u103B\u102C\u1038\u1000\u102D\u102F\u101E\u102C Warranty \u1010\u1004\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B");
      return true;
    }
    const existingClaim = await getWarrantyClaim(env, ord.id);
    if (existingClaim?.status === "reviewing") {
      await sendMessage(
        env,
        user.telegram_id,
        `<b>\u{1F7E1} Warranty Claim \u1005\u1005\u103A\u1006\u1031\u1038\u1014\u1031\u1006\u1032\u1015\u102B</b>
Order: <code>${escHtml(ord.order_no)}</code>

\u1012\u102E Order \u1021\u1010\u103D\u1000\u103A Warranty Claim \u1010\u1004\u103A\u1011\u102C\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1016\u103C\u1005\u103A\u101C\u102D\u102F\u1037 \u1011\u1015\u103A\u1019\u1036\u1010\u1004\u103A\u101B\u1014\u103A \u1019\u101C\u102D\u102F\u1021\u1015\u103A\u1015\u102B\u104B Admin \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038 \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038 \u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u1015\u103C\u1014\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B`,
        { inline_keyboard: [[{ text: "My Orders", callback_data: "orders:list:0", style: "primary" }]] }
      );
      return true;
    }
    const wtyProd = await env.DB.prepare("SELECT warranty FROM bot_products WHERE id = ?").bind(ord.product_id).first();
    const wtyCheck = evaluateWarrantyWindow(wtyProd?.warranty, ord.created_at);
    if (wtyCheck.status === "expired" || wtyCheck.status === "none") {
      await sendMessage(
        env,
        user.telegram_id,
        `<b>\u26AA Warranty \u101E\u1000\u103A\u1010\u1019\u103A\u1038\u1000\u102F\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E</b>
Order: <code>${escHtml(ord.order_no)}</code>
Product: <b>${escHtml(ord.product_name)}</b>
` + (wtyProd?.warranty ? `Warranty: ${escHtml(wtyProd.warranty)}
` : "") + `
Warranty \u101E\u1000\u103A\u1010\u1019\u103A\u1038\u1000\u103B\u1031\u102C\u103A\u101C\u103D\u1014\u103A\u101E\u103D\u102C\u1038\u1015\u103C\u102E\u1016\u103C\u1005\u103A\u101C\u102D\u102F\u1037 Claim \u1010\u1004\u103A\u101C\u102D\u102F\u1037\u1019\u101B\u1010\u1031\u102C\u1037\u1015\u102B\u104B \u1010\u1001\u103C\u102C\u1038\u1019\u1031\u1038\u1019\u103C\u1014\u103A\u1038\u1005\u101B\u102C\u101B\u103E\u102D\u1015\u102B\u1000 Support \u1000\u102D\u102F \u1006\u1000\u103A\u101E\u103D\u101A\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B`,
        {
          inline_keyboard: [
            [{ text: "\u{1F4AC} Support", callback_data: "sup:live", style: "primary" }],
            [{ text: "My Orders", callback_data: "orders:list:0", style: "primary" }]
          ]
        }
      );
      return true;
    }
    await setUserState(env, user.telegram_id, { action: "warranty_account", orderId: ord.id });
    const wtyTerm = wtyProd?.warranty ? escHtml(wtyProd.warranty) : "Product Warranty Policy";
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u{1F6E0} Warranty Claim (1/3)</b>
Order: <code>${escHtml(ord.order_no)}</code>
Product: <b>${escHtml(ord.product_name)}</b>

<b>\u{1F4DC} Warranty \u1005\u100A\u103A\u1038\u1000\u1019\u103A\u1038\u1001\u103B\u1000\u103A (${wtyTerm}):</b>
\u2022 Account Email / Password \u1019\u1015\u103C\u1031\u102C\u1004\u103A\u1038\u101C\u1032\u101B
\u2022 \u101E\u1010\u103A\u1019\u103E\u1010\u103A Device \u1021\u101B\u1031\u1021\u1010\u103D\u1000\u103A\u1021\u1010\u102D\u102F\u1004\u103A\u1038\u101E\u102C \u101E\u102F\u1036\u1038\u101B\u1014\u103A
\u2022 Error Screenshot \u1015\u102F\u1036 \u1021\u1015\u103C\u100A\u1037\u103A\u1021\u1005\u102F\u1036 \u1015\u1030\u1038\u1010\u103D\u1032\u1015\u1031\u1038\u101B\u1014\u103A

\u1041\u104B \u101D\u101A\u103A\u1011\u102C\u1038\u1010\u1032\u1037 Product / Account \u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A \u1021\u1015\u103C\u100A\u1037\u103A\u1021\u1005\u102F\u1036 (Email / Password / Key) \u1000\u102D\u102F \u1015\u103C\u1014\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "wty:cancel", style: "danger" }]] }
    );
    return true;
  }
  if (data === "wty:cancel") {
    await setUserState(env, user.telegram_id, null);
    await showMainMenu(env, user, settings, msgId);
    return true;
  }
  if (data.startsWith("wty:submit:")) {
    const rawState = user.state ? JSON.parse(user.state) : null;
    if (!rawState || rawState.action !== "warranty_confirm") {
      await sendMessage(env, user.telegram_id, "Warranty \u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A \u1019\u1015\u103C\u100A\u1037\u103A\u1005\u102F\u1036\u101E\u1031\u1038\u1015\u102B\u104B Order \u1011\u1032\u1000\u1014\u1031 \u1015\u103C\u1014\u103A\u1005\u1010\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u104B");
      return true;
    }
    if (!rawState.accountInfo.trim() || !rawState.photoFileId || !rawState.errorText.trim()) {
      await sendMessage(env, user.telegram_id, "\u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A \u1043 \u1001\u102F\u101C\u102F\u1036\u1038 \u1021\u1015\u103C\u100A\u1037\u103A\u1021\u1005\u102F\u1036 \u1019\u1016\u103C\u1005\u103A\u101E\u1031\u1038\u1015\u102B\u104B");
      return true;
    }
    const ord = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ? AND telegram_id = ?").bind(rawState.orderId, user.telegram_id).first();
    await setUserState(env, user.telegram_id, null);
    if (!ord) return true;
    const existingClaim = await getWarrantyClaim(env, ord.id);
    if (existingClaim?.status === "reviewing") {
      await sendMessage(
        env,
        user.telegram_id,
        `\u{1F7E1} <code>${escHtml(ord.order_no)}</code> \u1021\u1010\u103D\u1000\u103A Warranty Claim \u1010\u1004\u103A\u1011\u102C\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038 (Reviewing) \u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B`
      );
      return true;
    }
    await upsertWarrantyClaim(env, ord.id, user.telegram_id, "reviewing", rawState.errorText.slice(0, 120), rawState.photoFileId);
    const adminId = (env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim();
    if (adminId) {
      const supMeta = await env.DB.prepare(
        `SELECT s.name AS source_name FROM bot_products p LEFT JOIN bot_sources s ON p.source_id = s.id WHERE p.id = ?`
      ).bind(ord.product_id).first();
      const supLabel = supMeta?.source_name ? escHtml(supMeta.source_name) : "Manual / Pre-Stock";
      const uname = user.username ? `@${escHtml(user.username)}` : escHtml(user.first_name || "Customer");
      const origKey = (ord.delivered_key || "-").slice(0, 220);
      const caption = `<b>\u{1F6E0} Warranty Claim \u2014 ${escHtml(ord.order_no)}</b>
Customer: ${uname} (<code>${user.telegram_id}</code>)
Product: <b>${escHtml(ord.product_name)}</b> x${ord.quantity}
Supplier: <b>${supLabel}</b> \xB7 Paid: <b>${fmtMmk(ord.total_amount)}</b>

<b>1) Customer \u1015\u102D\u102F\u1037\u1010\u1032\u1037 Account:</b>
<code>${escHtml(rawState.accountInfo.slice(0, 250))}</code>

<b>2) Error \u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u1021\u101B\u102C:</b>
${escHtml(rawState.errorText.slice(0, 250))}

<b>DB Original Key:</b>
<code>${escHtml(origKey)}</code>`;
      const supCopyText = `Warranty Claim | Order: ${ord.order_no} | Product: ${ord.product_name.slice(0, 48)} | Account: ${(ord.delivered_key || rawState.accountInfo).replace(/\s+/g, " ").trim().slice(0, 72)} | Error: ${rawState.errorText.replace(/\s+/g, " ").trim().slice(0, 64)}`.slice(0, 250);
      const supCopyBtn = copyBtn("\u{1F4CB} Copy for Supplier", supCopyText, "primary");
      const adminRows = [
        [{ text: "\u{1F501} Replace (\u1021\u101E\u1005\u103A\u1015\u103C\u1014\u103A\u1015\u1031\u1038)", callback_data: `adm:wty:rep:${ord.id}`, style: "success" }],
        [
          { text: "\u{1F4B8} Refund Wallet", callback_data: `adm:wty:ref:${ord.id}`, style: "primary" },
          { text: "\u274C Reject Claim", callback_data: `adm:wty:rej:${ord.id}`, style: "danger" }
        ]
      ];
      if (supCopyBtn) adminRows.push([supCopyBtn]);
      const adminKb = { inline_keyboard: adminRows };
      await sendPhoto(env, adminId, rawState.photoFileId, caption.slice(0, 1020), adminKb);
    }
    const waitNote = isAdminOffline(settings) ? escHtml(getOfflineNotice(settings)) : "Admin \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038 \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038 \u1016\u103C\u1031\u101B\u103E\u1004\u103A\u1038\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B";
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u2705 Warranty Claim \u1010\u1004\u103A\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E</b>
Order: <code>${escHtml(ord.order_no)}</code>

${waitNote}`,
      { inline_keyboard: [[{ text: "Home", callback_data: "home:menu", style: "primary" }]] }
    );
    return true;
  }
  return false;
}
async function sendTopupPaymentScreen(env, user, method, amount, settings) {
  if (method === "kpay" && !isKpayEnabled(settings)) {
    await sendMessage(env, user.telegram_id, "KBZPay \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u1019\u103E\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B");
    return;
  }
  if (method === "mmqr" && !isMmqrEnabled(settings)) {
    await sendMessage(env, user.telegram_id, "MMQR \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u1019\u103E\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B");
    return;
  }
  if (amount < 1e3) {
    await sendMessage(env, user.telegram_id, "\u1021\u1014\u100A\u103A\u1038\u1006\u102F\u1036\u1038 1,000 MMK \u1016\u103C\u100A\u1037\u103A\u101B\u1015\u102B\u1019\u100A\u103A\u104B");
    return;
  }
  if (method === "mmqr" && isMmPayConfigured(env)) {
    const topupNo = genCode("TOP");
    const now = nowSec();
    await env.DB.prepare(
      `INSERT INTO bot_topups
        (topup_no, telegram_id, username, amount, payment_method, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'mmqr', 'pending_payment', ?, ?)`
    ).bind(topupNo, user.telegram_id, user.username, amount, now, now).run();
    const mm = await createMmPayQr(env, {
      orderId: topupNo,
      amount,
      callbackUrl: getMmPayCallbackUrl(),
      customMessage: `Wallet Top-Up ${topupNo}`,
      items: [{ name: "Wallet Top-Up", amount, quantity: 1 }]
    });
    if (mm.ok && mm.qrImageUrl) {
      await setUserState(env, user.telegram_id, null);
      const autoCaption = `<b>Wallet Top-Up: <code>${topupNo}</code></b>${mm.isSandbox ? " [SANDBOX]" : ""}
Amount: <b>${fmtMmk(amount)}</b>
Timer: <b>15 mins</b>

MMQR \u1000\u102D\u102F Scan \u1016\u1010\u103A\u1015\u103C\u102E\u1038 \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u1015\u102B (\u1015\u102F\u1036\u1000\u102D\u102F\u1014\u103E\u102D\u1015\u103A\u104D Save / Download QR \u101C\u102F\u1015\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A)\u104B
\u1004\u103D\u1031\u101D\u1004\u103A\u1015\u103C\u102E\u1038\u1010\u102C\u1014\u1032\u1037 Wallet \u1011\u1032 Auto \u1011\u100A\u1037\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A (\u1015\u103C\u1031\u1005\u102C\u1015\u102D\u102F\u1037\u1005\u101B\u102C \u1019\u101C\u102D\u102F\u1015\u102B)\u104B

<i>Payment powered by myanmyanpay</i>`;
      const sent = await sendPhoto(env, user.telegram_id, mm.qrImageUrl, autoCaption, {
        inline_keyboard: [
          [{ text: "\u{1F504} Check Payment Status", callback_data: `top:chk:${topupNo}`, style: "primary" }],
          [{ text: "Home", callback_data: "home:menu", style: "primary" }]
        ]
      });
      if (sent.ok) return;
    }
  }
  await setUserState(env, user.telegram_id, { action: "await_topup_slip", amount, method });
  const qrFileId = method === "mmqr" ? settings.mmqr_file_id : settings.kpay_qr_file_id;
  const accName = method === "mmqr" ? settings.mmqr_name : settings.kpay_name;
  const phone = settings.kpay_phone || "09xxxxxxxxx";
  const caption = `<b>Wallet Top-Up</b>
Amount: <b><code>${amount}</code> MMK</b>
Method: ${method === "mmqr" ? "MMQR" : "KBZPay"}
Name: ${escHtml(accName || "Set via /admin")}
` + (method === "kpay" ? `Phone: <code>${escHtml(phone)}</code>
` : "") + `
\u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1015\u103C\u102E\u1038\u1015\u102B\u1000 \u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1014\u103E\u1004\u1037\u103A \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B`;
  const topCopyRow = [];
  if (method === "kpay" && phone && phone !== "09xxxxxxxxx") {
    const pb = copyBtn("\u{1F4F1} Copy KPay No.", phone, "primary");
    if (pb) topCopyRow.push(pb);
  }
  const ab = copyBtn("\u{1F4B0} Copy Amount", String(amount), "primary");
  if (ab) topCopyRow.push(ab);
  const kb = {
    inline_keyboard: [
      ...topCopyRow.length ? [topCopyRow] : [],
      [{ text: "Cancel", callback_data: "home:menu", style: "danger" }]
    ]
  };
  if (qrFileId) await sendPhoto(env, user.telegram_id, qrFileId, caption, kb);
  else await sendMessage(env, user.telegram_id, caption, kb);
}
function isPlaceholderTxnRef(ref) {
  const r = ref.trim().toUpperCase();
  if (!r) return true;
  if (/^([A-Z0-9])\1{3,}$/.test(r)) return true;
  const bad = /* @__PURE__ */ new Set([
    "1234",
    "12345",
    "123456",
    "1234567",
    "12345678",
    "654321",
    "54321",
    "4321",
    "012345",
    "0123456",
    "TEST",
    "FAKE",
    "NONE",
    "NULL"
  ]);
  return bad.has(r);
}
async function finalizeOrderSlipSubmission(env, user, settings, orderId, slipFileId, photoUniqueId, txnRef, forwardedSlip = false) {
  if (isPlaceholderTxnRef(txnRef)) {
    await sendMessage(
      env,
      user.telegram_id,
      `\u26A0\uFE0F <code>${escHtml(txnRef)}</code> \u101E\u100A\u103A \u1019\u103E\u1014\u103A\u1000\u1014\u103A\u101E\u1031\u102C Transaction ID \u1019\u101F\u102F\u1010\u103A\u1015\u102B\u104B \u1015\u103C\u1031\u1005\u102C\u1015\u1031\u102B\u103A\u101B\u103E\u102D <b>\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038\u1021\u1019\u103E\u1014\u103A</b> \u1000\u102D\u102F \u1015\u103C\u1014\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B`
    );
    return;
  }
  if (await isDuplicateTxnRef(env, txnRef)) {
    await sendMessage(
      env,
      user.telegram_id,
      `Ref <code>${escHtml(txnRef)}</code> \u1000\u102D\u102F \u1021\u101B\u1004\u103A\u1000 \u101E\u102F\u1036\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B \u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1021\u101E\u1005\u103A\u104F \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 \u1015\u103C\u1014\u103A\u1015\u102D\u102F\u1037\u1015\u102B\u104B`
    );
    return;
  }
  await env.DB.prepare(
    "UPDATE bot_orders SET slip_file_id = COALESCE(?, slip_file_id), txn_ref = ?, status = 'pending_review', updated_at = ? WHERE id = ? AND telegram_id = ?"
  ).bind(slipFileId ?? null, txnRef, nowSec(), orderId, user.telegram_id).run();
  await setUserState(env, user.telegram_id, null);
  const orderTail = isAdminOffline(settings) ? escHtml(getOfflineNotice(settings)) : `Admin \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038 \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A`;
  await sendMessage(
    env,
    user.telegram_id,
    `<b>\u2705 \u1004\u103D\u1031\u1015\u1031\u1038\u1001\u103B\u1031\u1019\u103E\u102F \u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u1015\u103C\u102E (Order Confirmed)</b> \u2014 ${orderTail}

Ref: <code>${escHtml(txnRef)}</code>`,
    { inline_keyboard: [[{ text: "My Orders", callback_data: "orders:list:0", style: "primary" }]] }
  );
  void sendChatAction(env, user.telegram_id, "typing");
  const dupPhoto = await checkAndRecordSlipHash(env, photoUniqueId, "order", orderId, user.telegram_id);
  await notifyAdminNewOrder(env, orderId, dupPhoto, forwardedSlip);
}
async function finalizeTopupSlipSubmission(env, user, settings, amount, method, slipFileId, photoUniqueId, txnRef, forwardedSlip = false) {
  if (isPlaceholderTxnRef(txnRef)) {
    await sendMessage(
      env,
      user.telegram_id,
      `\u26A0\uFE0F <code>${escHtml(txnRef)}</code> \u101E\u100A\u103A \u1019\u103E\u1014\u103A\u1000\u1014\u103A\u101E\u1031\u102C Transaction ID \u1019\u101F\u102F\u1010\u103A\u1015\u102B\u104B \u1015\u103C\u1031\u1005\u102C\u1015\u1031\u102B\u103A\u101B\u103E\u102D <b>\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038\u1021\u1019\u103E\u1014\u103A</b> \u1000\u102D\u102F \u1015\u103C\u1014\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B`
    );
    return;
  }
  if (await isDuplicateTxnRef(env, txnRef)) {
    await sendMessage(env, user.telegram_id, `Ref <code>${escHtml(txnRef)}</code> \u1000\u102D\u102F \u101E\u102F\u1036\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B`);
    return;
  }
  const topupNo = genCode("TOP");
  const now = nowSec();
  const res = await env.DB.prepare(
    `INSERT INTO bot_topups
      (topup_no, telegram_id, username, amount, payment_method, txn_ref, slip_file_id, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?)`
  ).bind(
    topupNo,
    user.telegram_id,
    user.username,
    amount,
    method,
    txnRef,
    slipFileId ?? null,
    now,
    now
  ).run();
  const topupId = Number(res.meta?.last_row_id);
  await setUserState(env, user.telegram_id, null);
  const topupNote = isAdminOffline(settings) ? `\u{1F319} ${escHtml(getOfflineNotice(settings))}` : `Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038 Wallet \u1011\u1032 \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038 \u1011\u100A\u1037\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B`;
  await sendMessage(
    env,
    user.telegram_id,
    `<b>\u2705 Top-Up \u1015\u103C\u1031\u1005\u102C \u101C\u1000\u103A\u1001\u1036\u101B\u101B\u103E\u102D\u1015\u102B\u1015\u103C\u102E</b>
ID: <code>${topupNo}</code>
Amount: <b>${fmtMmk(amount)}</b>

${topupNote}`
  );
  const adminId = (env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim();
  if (adminId) {
    const uname = user.username ? `@${escHtml(user.username)}` : `ID ${user.telegram_id}`;
    const [aiCheck, dupPhoto, bankSmsLine] = await Promise.all([
      slipFileId ? analyzePaymentSlip(env, slipFileId, amount, "topup", topupId) : Promise.resolve(null),
      checkAndRecordSlipHash(env, photoUniqueId, "topup", topupId, user.telegram_id),
      verifyAgainstBankSms(env, amount, txnRef, topupNo)
    ]);
    const fwdLine = forwardedSlip ? `\u26A0\uFE0F <b>FORWARDED PHOTO:</b> \u1010\u1001\u103C\u102C\u1038 Chat \u1019\u103E Forward \u101C\u102F\u1015\u103A\u1015\u102D\u102F\u1037\u1011\u102C\u1038\u101E\u1031\u102C \u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036\u1016\u103C\u1005\u103A\u1015\u102B\u101E\u100A\u103A!
` : "";
    const dupLine = dupPhoto?.isDuplicate ? `
\u{1F6A8} <b>EXACT SAME PHOTO:</b> \u1021\u101B\u1004\u103A\u1010\u1004\u103A\u1015\u103C\u102E\u1038\u101E\u102C\u1038 \u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036\u1014\u1032\u1037 \u1010\u1005\u103A\u1011\u1015\u103A\u1010\u100A\u103A\u1038\u1010\u1030\u1014\u1031\u1015\u102B\u101E\u100A\u103A!` : "";
    const caption = fwdLine + `<b>Top-Up: ${topupNo}</b>
Customer: ${uname} (<code>${user.telegram_id}</code>)
Amount: <b>${fmtMmk(amount)}</b> (${method.toUpperCase()})
Ref: <code>${escHtml(txnRef)}</code>` + bankSmsLine + dupLine + (aiCheck?.summaryHtml || "");
    const kb = {
      inline_keyboard: [
        [
          { text: "Approve", callback_data: `adm:top:ok:${topupId}`, style: "success" },
          { text: "Reject", callback_data: `adm:top:no:${topupId}`, style: "danger" }
        ]
      ]
    };
    const sent = slipFileId ? await sendPhoto(env, adminId, slipFileId, caption, kb) : await sendMessage(env, adminId, caption, kb);
    if (sent.messageId) {
      await env.DB.prepare("UPDATE bot_topups SET admin_msg_id = ? WHERE id = ?").bind(sent.messageId, topupId).run();
    }
  }
}
function isLowResSlipPhoto(photo) {
  if (!photo) return false;
  const minDim = Math.min(photo.width || 0, photo.height || 0);
  const maxDim = Math.max(photo.width || 0, photo.height || 0);
  if (minDim > 0 && minDim < 320) return true;
  if (maxDim > 0 && maxDim < 500) return true;
  if (typeof photo.file_size === "number" && photo.file_size > 0 && photo.file_size < 18e3) return true;
  return false;
}
async function handleCustomerStateMessage(env, msg, user, state, settings) {
  const text = (msg.text || msg.caption || "").trim();
  const lastPhoto = msg.photo?.length ? msg.photo[msg.photo.length - 1] : void 0;
  const photoId = lastPhoto?.file_id;
  const photoUniqueId = lastPhoto?.file_unique_id;
  const isForwardedPhoto = Boolean(photoId && (msg.forward_origin || msg.forward_from || msg.forward_from_chat || msg.forward_sender_name));
  if (state.action === "await_qty") {
    const qty = Number(text.replace(/[^0-9]/g, ""));
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      await sendMessage(env, user.telegram_id, "1 \u1019\u103E 100 \u1021\u1010\u103D\u1004\u103A\u1038 \u1014\u1036\u1015\u102B\u1010\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B\u104B");
      return true;
    }
    await showPaymentChoice(env, user, state.productId, qty, "");
    return true;
  }
  if (state.action === "await_search") {
    await setUserState(env, user.telegram_id, null);
    await handleSearchQuery(env, user.telegram_id, text);
    return true;
  }
  if (state.action === "await_target_email") {
    const email = text.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      await sendMessage(env, user.telegram_id, "Email \u101C\u102D\u1015\u103A\u1005\u102C \u1021\u1019\u103E\u1014\u103A \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B (\u1025\u1015\u1019\u102C: example@gmail.com):");
      return true;
    }
    await setUserState(env, user.telegram_id, null);
    await createOrderAndCheckout(env, user, state.productId, state.qty, state.method, "", email);
    return true;
  }
  if (state.action === "await_order_slip") {
    if (photoId && isLowResSlipPhoto(lastPhoto)) {
      await sendMessage(
        env,
        user.telegram_id,
        "\u26A0\uFE0F <b>\u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1021\u101B\u1019\u103A\u1038\u101E\u1031\u1038/\u101D\u102B\u1038\u1014\u1031\u1015\u102B\u101E\u100A\u103A</b>\nAdmin \u1005\u1005\u103A\u1006\u1031\u1038\u101C\u102D\u102F\u1037\u101B\u1021\u1031\u102C\u1004\u103A <b>Transaction ID \u1014\u1032\u1037 \u1004\u103D\u1031\u1015\u1019\u102C\u100F</b> \u101B\u103E\u1004\u103A\u1038\u101B\u103E\u1004\u103A\u1038\u101C\u1004\u103A\u1038\u101C\u1004\u103A\u1038 \u1019\u103C\u1004\u103A\u101B\u1010\u1032\u1037 \u1019\u1030\u101B\u1004\u103A\u1038 Screenshot (HD) \u1000\u102D\u102F \u1015\u103C\u1014\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104B"
      );
      return true;
    }
    if (photoId || text) void reactMessage(env, msg.chat.id, msg.message_id, "\u{1F440}");
    const slipFileId = photoId || state.slipFileId;
    const refMatch = text.match(/[A-Za-z0-9]{4,24}/);
    const txnRef = refMatch ? refMatch[0].toUpperCase() : "";
    if (photoId && !txnRef) {
      await setUserState(env, user.telegram_id, {
        action: "await_order_slip",
        orderId: state.orderId,
        slipFileId: photoId,
        slipUniqueId: photoUniqueId,
        forwardedSlip: isForwardedPhoto
      });
      void sendChatAction(env, user.telegram_id, "typing");
      let extractedRef = "";
      try {
        const ai = await analyzePaymentSlip(env, photoId, 0, "order", state.orderId);
        if (ai.aiTxnId.length >= 6) extractedRef = ai.aiTxnId.slice(-6).toUpperCase();
      } catch {
      }
      if (extractedRef) {
        await sendMessage(
          env,
          user.telegram_id,
          `<b>\u{1F50E} \u1015\u103C\u1031\u1005\u102C\u1019\u103E Transaction ID \u1016\u1010\u103A\u1010\u103D\u1031\u1037\u1015\u102B\u101E\u100A\u103A</b>
\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038: <code>${escHtml(extractedRef)}</code>

\u1019\u103E\u1014\u103A\u1000\u1014\u103A\u1015\u102B\u1000 \u1021\u1031\u102C\u1000\u103A\u1000 <b>Confirm</b> \u1001\u101C\u102F\u1010\u103A\u1000\u102D\u102F \u1041 \u1001\u103B\u1000\u103A\u1014\u103E\u102D\u1015\u103A\u1015\u1031\u1038\u1015\u102B\u104B
<i>(\u1019\u103E\u102C\u1038\u1014\u1031\u1015\u102B\u1000 \u1019\u103E\u1014\u103A\u1000\u1014\u103A\u1010\u1032\u1037 \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038\u1000\u102D\u102F \u1000\u102D\u102F\u101A\u103A\u1010\u102D\u102F\u1004\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A)</i>`,
          {
            inline_keyboard: [
              [
                {
                  text: `\u2705 Confirm Ref: ${extractedRef}`,
                  callback_data: `ord:refok:${state.orderId}:${extractedRef}`,
                  style: "success"
                }
              ]
            ]
          }
        );
      } else {
        await sendMessage(env, user.telegram_id, "\u1015\u103C\u1031\u1005\u102C\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 (Transaction ID) \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:");
      }
      return true;
    }
    if (!txnRef) {
      await sendMessage(env, user.telegram_id, "\u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1014\u103E\u1004\u1037\u103A \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B");
      return true;
    }
    await finalizeOrderSlipSubmission(
      env,
      user,
      settings,
      state.orderId,
      slipFileId,
      photoUniqueId || state.slipUniqueId,
      txnRef,
      Boolean(isForwardedPhoto || state.forwardedSlip)
    );
    return true;
  }
  if (state.action === "await_topup_amount") {
    const amount = Number(text.replace(/[^0-9]/g, ""));
    if (!Number.isInteger(amount) || amount < 1e3) {
      await sendMessage(env, user.telegram_id, "\u1021\u1014\u100A\u103A\u1038\u1006\u102F\u1036\u1038 1,000 MMK \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1025\u1015\u1019\u102C: 20000)\u104B");
      return true;
    }
    await sendTopupPaymentScreen(env, user, state.method, amount, settings);
    return true;
  }
  if (state.action === "await_topup_slip") {
    if (photoId && isLowResSlipPhoto(lastPhoto)) {
      await sendMessage(
        env,
        user.telegram_id,
        "\u26A0\uFE0F <b>\u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1021\u101B\u1019\u103A\u1038\u101E\u1031\u1038/\u101D\u102B\u1038\u1014\u1031\u1015\u102B\u101E\u100A\u103A</b>\nAdmin \u1005\u1005\u103A\u1006\u1031\u1038\u101C\u102D\u102F\u1037\u101B\u1021\u1031\u102C\u1004\u103A <b>Transaction ID \u1014\u1032\u1037 \u1004\u103D\u1031\u1015\u1019\u102C\u100F</b> \u101B\u103E\u1004\u103A\u1038\u101B\u103E\u1004\u103A\u1038\u101C\u1004\u103A\u1038\u101C\u1004\u103A\u1038 \u1019\u103C\u1004\u103A\u101B\u1010\u1032\u1037 \u1019\u1030\u101B\u1004\u103A\u1038 Screenshot (HD) \u1000\u102D\u102F \u1015\u103C\u1014\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104B"
      );
      return true;
    }
    if (photoId || text) void reactMessage(env, msg.chat.id, msg.message_id, "\u{1F440}");
    const slipFileId = photoId || state.slipFileId;
    const refMatch = text.match(/[A-Za-z0-9]{4,24}/);
    const txnRef = refMatch ? refMatch[0].toUpperCase() : "";
    if (photoId && !txnRef) {
      await setUserState(env, user.telegram_id, { ...state, slipFileId: photoId, slipUniqueId: photoUniqueId, forwardedSlip: isForwardedPhoto });
      void sendChatAction(env, user.telegram_id, "typing");
      let extractedRef = "";
      try {
        const ai = await analyzePaymentSlip(env, photoId, state.amount, "topup", 0);
        if (ai.aiTxnId.length >= 6) extractedRef = ai.aiTxnId.slice(-6).toUpperCase();
      } catch {
      }
      if (extractedRef) {
        await sendMessage(
          env,
          user.telegram_id,
          `<b>\u{1F50E} \u1015\u103C\u1031\u1005\u102C\u1019\u103E Transaction ID \u1016\u1010\u103A\u1010\u103D\u1031\u1037\u1015\u102B\u101E\u100A\u103A</b>
\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038: <code>${escHtml(extractedRef)}</code>

\u1019\u103E\u1014\u103A\u1000\u1014\u103A\u1015\u102B\u1000 \u1021\u1031\u102C\u1000\u103A\u1000 <b>Confirm</b> \u1001\u101C\u102F\u1010\u103A\u1000\u102D\u102F \u1041 \u1001\u103B\u1000\u103A\u1014\u103E\u102D\u1015\u103A\u1015\u1031\u1038\u1015\u102B\u104B
<i>(\u1019\u103E\u102C\u1038\u1014\u1031\u1015\u102B\u1000 \u1019\u103E\u1014\u103A\u1000\u1014\u103A\u1010\u1032\u1037 \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038\u1000\u102D\u102F \u1000\u102D\u102F\u101A\u103A\u1010\u102D\u102F\u1004\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A)</i>`,
          {
            inline_keyboard: [
              [
                {
                  text: `\u2705 Confirm Ref: ${extractedRef}`,
                  callback_data: `top:refok:${extractedRef}`,
                  style: "success"
                }
              ]
            ]
          }
        );
      } else {
        await sendMessage(env, user.telegram_id, "\u1015\u103C\u1031\u1005\u102C\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 (Transaction ID) \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:");
      }
      return true;
    }
    if (!txnRef) {
      await sendMessage(env, user.telegram_id, "\u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1014\u103E\u1004\u1037\u103A \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B");
      return true;
    }
    await finalizeTopupSlipSubmission(
      env,
      user,
      settings,
      state.amount,
      state.method,
      slipFileId,
      photoUniqueId || state.slipUniqueId,
      txnRef,
      Boolean(isForwardedPhoto || state.forwardedSlip)
    );
    return true;
  }
  if (state.action === "ai_setup_tutor") {
    void sendChatAction(env, user.telegram_id, "typing");
    const o = await env.DB.prepare("SELECT id, order_no, product_id, product_name FROM bot_orders WHERE id = ? AND telegram_id = ?").bind(state.orderId, user.telegram_id).first();
    if (!o) {
      await setUserState(env, user.telegram_id, null);
      return true;
    }
    const prod = await env.DB.prepare("SELECT category, usage_guide, warranty FROM bot_products WHERE id = ?").bind(o.product_id).first();
    const tutorAns = await askAiSetupTutor(
      env,
      o.product_name,
      prod?.category || "",
      prod?.usage_guide || "",
      prod?.warranty || "",
      text || (photoId ? "\u1012\u102E Error Screenshot \u1000\u102D\u102F \u1000\u103C\u100A\u1037\u103A\u1015\u103C\u102E\u1038 \u1016\u103C\u1031\u101B\u103E\u1004\u103A\u1038\u1014\u100A\u103A\u1038 \u1015\u103C\u1031\u102C\u1015\u103C\u1015\u1031\u1038\u1015\u102B" : "Login / Setup \u1000\u1030\u100A\u102E\u1015\u1031\u1038\u1015\u102B"),
      photoId,
      user.telegram_id
    );
    await sendMessage(env, user.telegram_id, formatAiReplyHtml(tutorAns), {
      inline_keyboard: [
        [
          { text: "\u{1F4E6} View Order", callback_data: `orders:view:${o.id}`, style: "primary" },
          { text: "\u{1F4AC} Admin Support", callback_data: `sup:ord:${o.id}`, style: "primary" }
        ],
        [{ text: "\u2705 \u1021\u1006\u1004\u103A\u1015\u103C\u1031\u101E\u103D\u102C\u1038\u1015\u102B\u1015\u103C\u102E (Home)", callback_data: "home:menu", style: "success" }]
      ]
    });
    return true;
  }
  if (state.action === "ai_chat") {
    void sendChatAction(env, user.telegram_id, "typing");
    const res = await askAiShoppingConcierge(
      env,
      text || "Hello",
      settings.store_name || "TM-Tech Store",
      settings.admin_username || "",
      user.telegram_id,
      settings
    );
    const aiRows = res.recommended.map((p) => [
      {
        text: `\u{1F6CD} ${p.name.slice(0, 28)} \u2014 ${fmtMmk(p.price)}`,
        callback_data: `shop:prod:${p.id}`,
        style: "success"
      }
    ]);
    aiRows.push([
      { text: "\u{1F9F9} New Chat", callback_data: "sup:ai:clear", style: "primary" },
      { text: "\u{1F4AC} Admin Support", callback_data: "sup:live", style: "primary" }
    ]);
    aiRows.push([
      { text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" },
      { text: "Home", callback_data: "home:menu", style: "primary" }
    ]);
    await sendMessage(env, user.telegram_id, formatAiReplyHtml(res.answer), {
      inline_keyboard: aiRows
    });
    return true;
  }
  if (state.action === "live_chat") {
    void reactMessage(env, msg.chat.id, msg.message_id, "\u{1F44D}");
    await ensureSupportTicketsTable(env);
    const now = nowSec();
    const incomingText = `${state.topic ? `[${state.topic}] ` : ""}${text || (photoId ? "[Photo]" : "")}`;
    const existingOpen = await env.DB.prepare(
      "SELECT id, message_text FROM bot_support_tickets WHERE telegram_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1"
    ).bind(user.telegram_id).first();
    let ticketId = 0;
    let isMerged = false;
    if (existingOpen) {
      ticketId = existingOpen.id;
      isMerged = true;
      const mergedText = `${existingOpen.message_text}
+ ${incomingText}`.slice(-1800);
      await env.DB.prepare(
        "UPDATE bot_support_tickets SET message_text = ?, photo_file_id = COALESCE(?, photo_file_id), updated_at = ? WHERE id = ?"
      ).bind(mergedText, photoId ?? null, now, ticketId).run();
    } else {
      const tktRes = await env.DB.prepare(
        `INSERT INTO bot_support_tickets
          (telegram_id, username, first_name, message_text, photo_file_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`
      ).bind(
        user.telegram_id,
        user.username ?? null,
        user.first_name ?? null,
        incomingText,
        photoId ?? null,
        now,
        now
      ).run();
      ticketId = Number(tktRes.meta?.last_row_id || 0);
    }
    const adminId = (env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim();
    if (adminId) {
      const uname = user.username ? `@${escHtml(user.username)}` : escHtml(user.first_name || "Customer");
      const topicTag = state.topic ? ` [${escHtml(state.topic)}]` : "";
      const mergeTag = isMerged ? " (\u2795 Merged)" : "";
      const header = `<b>\u{1F3AB} Ticket #${ticketId}${mergeTag}${topicTag} \xB7 ${uname}</b> (<code>${user.telegram_id}</code>)` + (text ? `

${escHtml(text)}` : "") + `

<i>\u21A9\uFE0F Swipe-Reply \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1021\u1031\u102C\u1000\u103A\u1000\u1001\u101C\u102F\u1010\u103A\u1016\u103C\u1004\u1037\u103A \u1016\u103C\u1031\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A</i>`;
      let mentionedOrd = null;
      const ordMatch = `${state.topic || ""} ${text || ""}`.match(/\bORD-[A-Z0-9]{4,16}\b/i);
      if (ordMatch) {
        mentionedOrd = await env.DB.prepare(
          "SELECT id, order_no FROM bot_orders WHERE UPPER(order_no) = ? LIMIT 1"
        ).bind(ordMatch[0].toUpperCase()).first();
      }
      const tktRows = [];
      if (mentionedOrd) {
        tktRows.push([
          { text: `\u{1F50E} View ${mentionedOrd.order_no}`, callback_data: `adm:ord:view:${mentionedOrd.id}`, style: "primary" }
        ]);
      }
      if (ticketId) {
        tktRows.push([
          { text: "\u{1F4AC} Reply", callback_data: `adm:tkt:reply:${ticketId}`, style: "primary" },
          { text: "\u{1F440} Checking", callback_data: `adm:tkt:ack:${ticketId}`, style: "primary" },
          { text: "\u2705 Resolve", callback_data: `adm:tkt:close:${ticketId}`, style: "success" }
        ]);
      }
      const supUidBtn = copyBtn("\u{1F4CB} Copy User ID", String(user.telegram_id), "primary");
      if (supUidBtn) tktRows.push([supUidBtn]);
      const tktKb = tktRows.length ? { inline_keyboard: tktRows } : void 0;
      const sent = photoId ? await sendPhoto(env, adminId, photoId, header, tktKb) : await sendMessage(env, adminId, header, tktKb);
      if (sent.messageId) {
        await Promise.all([
          env.DB.prepare(
            "INSERT OR REPLACE INTO bot_support_messages (telegram_id, admin_msg_id, created_at) VALUES (?, ?, ?)"
          ).bind(user.telegram_id, sent.messageId, now).run(),
          ticketId ? env.DB.prepare("UPDATE bot_support_tickets SET admin_msg_id = ? WHERE id = ?").bind(sent.messageId, ticketId).run() : Promise.resolve()
        ]);
      }
    }
    const baseConfirm = isMerged ? `\u101E\u1004\u1037\u103A Ticket #${ticketId} \u1011\u1032\u1000\u102D\u102F \u1005\u102C\u1011\u1015\u103A\u1015\u1031\u102B\u1004\u103A\u1038\u1011\u100A\u1037\u103A\u1015\u103C\u102E\u1038 Admin \u1006\u102E \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B` : `Ticket #${ticketId} \u1016\u103D\u1004\u1037\u103A\u1015\u103C\u102E\u1038 Admin \u1006\u102E \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B`;
    const supNote = isAdminOffline(settings) ? `${baseConfirm}

\u{1F319} ${escHtml(getOfflineNotice(settings))}` : `${baseConfirm} Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038 \u1015\u103C\u1014\u103A\u1016\u103C\u1031\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B`;
    await sendMessage(env, user.telegram_id, supNote, {
      inline_keyboard: [[{ text: "Home", callback_data: "home:menu", style: "primary" }]]
    });
    return true;
  }
  if (state.action === "warranty_account") {
    if (!text || text.length < 3) {
      await sendMessage(
        env,
        user.telegram_id,
        "\u101D\u101A\u103A\u1011\u102C\u1038\u1010\u1032\u1037 Product / Account \u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A \u1021\u1015\u103C\u100A\u1037\u103A\u1021\u1005\u102F\u1036\u1000\u102D\u102F \u1005\u102C\u1016\u103C\u1004\u1037\u103A \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:"
      );
      return true;
    }
    await setUserState(env, user.telegram_id, {
      action: "warranty_photo",
      orderId: state.orderId,
      accountInfo: text.slice(0, 500)
    });
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u{1F6E0} Warranty Claim (2/3)</b>

\u1042\u104B Error \u1010\u1000\u103A\u1014\u1031\u1010\u1032\u1037 <b>Screenshot \u1015\u102F\u1036</b> \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B (\u1015\u102F\u1036\u1019\u1016\u103C\u1005\u103A\u1019\u1014\u1031 \u101C\u102D\u102F\u1021\u1015\u103A\u1015\u102B\u101E\u100A\u103A):`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "wty:cancel", style: "danger" }]] }
    );
    return true;
  }
  if (state.action === "warranty_photo") {
    if (photoId) void reactMessage(env, msg.chat.id, msg.message_id, "\u{1F440}");
    if (!photoId) {
      await sendMessage(
        env,
        user.telegram_id,
        "Error \u1010\u1000\u103A\u1014\u1031\u1010\u1032\u1037 <b>Screenshot \u1015\u102F\u1036</b> \u1000\u102D\u102F Photo \u1021\u1016\u103C\u1005\u103A \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:"
      );
      return true;
    }
    await setUserState(env, user.telegram_id, {
      action: "warranty_error",
      orderId: state.orderId,
      accountInfo: state.accountInfo,
      photoFileId: photoId
    });
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u{1F6E0} Warranty Claim (3/3)</b>

\u1043\u104B \u1018\u102C Error \u1016\u103C\u1005\u103A\u1014\u1031\u1010\u102C\u101C\u1032 (\u1025\u1015\u1019\u102C Login \u1019\u101D\u1004\u103A\u1018\u1030\u1038 / Password \u1019\u103E\u102C\u1038\u1014\u1031\u1010\u101A\u103A / Plan \u1015\u103C\u102F\u1010\u103A\u101E\u103D\u102C\u1038\u1010\u101A\u103A) \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "wty:cancel", style: "danger" }]] }
    );
    return true;
  }
  if (state.action === "warranty_error") {
    if (!text || text.length < 2) {
      await sendMessage(env, user.telegram_id, "\u1018\u102C Error \u1016\u103C\u1005\u103A\u1014\u1031\u1010\u102C\u101C\u1032 \u1005\u102C\u1016\u103C\u1004\u1037\u103A \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:");
      return true;
    }
    const ord = await env.DB.prepare("SELECT order_no, product_name FROM bot_orders WHERE id = ?").bind(state.orderId).first();
    await setUserState(env, user.telegram_id, {
      action: "warranty_confirm",
      orderId: state.orderId,
      accountInfo: state.accountInfo,
      photoFileId: state.photoFileId,
      errorText: text.slice(0, 500)
    });
    void sendChatAction(env, user.telegram_id, "typing");
    const aiTip = await analyzeWarrantyErrorScreenshot(
      env,
      state.photoFileId,
      ord?.product_name || "Digital Product",
      text
    );
    const preview = `<b>\u{1F6E0} Warranty Claim \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u102B (\u1021\u1005\u102F\u1036\u1021\u101C\u1004\u103A)</b>
Order: <code>${escHtml(ord?.order_no || String(state.orderId))}</code>
Product: <b>${escHtml(ord?.product_name || "")}</b>

<b>1) Account:</b> <code>${escHtml(state.accountInfo.slice(0, 180))}</code>
<b>2) Error Screenshot:</b> \u2705 \u1015\u1030\u1038\u1010\u103D\u1032\u1015\u103C\u102E\u1038
<b>3) Error:</b> ${escHtml(text.slice(0, 180))}` + (aiTip ? `

<b>\u{1F916} AI \u1021\u1000\u103C\u1036\u1015\u103C\u102F\u1001\u103B\u1000\u103A (\u1021\u101B\u1004\u103A\u1005\u1019\u103A\u1038\u1000\u103C\u100A\u1037\u103A\u101B\u1014\u103A):</b>
${escHtml(aiTip)}` : "") + `

\u1019\u1016\u103C\u1031\u101B\u103E\u1004\u103A\u1038\u1014\u102D\u102F\u1004\u103A\u101E\u1031\u1038\u1015\u102B\u1000 <b>Submit</b> \u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 Admin \u1006\u102E \u1015\u102D\u102F\u1037\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B`;
    await sendPhoto(env, user.telegram_id, state.photoFileId, preview.slice(0, 1020), {
      inline_keyboard: [
        [{ text: "\u2705 Submit Warranty Claim", callback_data: `wty:submit:${state.orderId}`, style: "success" }],
        [{ text: "\u274C Cancel", callback_data: "wty:cancel", style: "danger" }]
      ]
    });
    return true;
  }
  if (state.action === "warranty_confirm") {
    await sendMessage(env, user.telegram_id, "\u1021\u1015\u1031\u102B\u103A\u1000 <b>\u2705 Submit Warranty Claim</b> \u1001\u101C\u102F\u1010\u103A\u1000\u102D\u102F \u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B (\u101E\u102D\u102F\u1037) Cancel \u1014\u103E\u102D\u1015\u103A\u1015\u102B\u104B");
    return true;
  }
  return false;
}

// src/admin.ts
async function showAdminUserCard(env, adminId, targetId, editMsgId) {
  const [u, ordStats, rejOrders, rejTopups] = await Promise.all([
    env.DB.prepare("SELECT * FROM bot_users WHERE telegram_id = ?").bind(targetId).first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount),0) AS spent FROM bot_orders WHERE telegram_id = ? AND status = 'delivered'"
    ).bind(targetId).first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM bot_orders WHERE telegram_id = ? AND status = 'rejected' AND payment_method != 'wallet'"
    ).bind(targetId).first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM bot_topups WHERE telegram_id = ? AND status = 'rejected'"
    ).bind(targetId).first()
  ]);
  if (!u) {
    await sendMessage(env, adminId, "User \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
    return;
  }
  const rejTotal = (rejOrders?.cnt ?? 0) + (rejTopups?.cnt ?? 0);
  const uname = u.username ? `@${escHtml(u.username)}` : "-";
  const text = `<b>User Profile</b>
Name: ${escHtml(u.first_name || "Customer")} (${uname})
ID: <code>${u.telegram_id}</code>
Status: <b>${u.banned ? "\u{1F6AB} BANNED" : "\u{1F7E2} Active"}</b>
Wallet: <b>${fmtMmk(u.balance)}</b>
Delivered Orders: <b>${ordStats?.cnt ?? 0}</b> (${fmtMmk(ordStats?.spent ?? 0)})
Rejected Slips: <b>${rejTotal}</b>`;
  const uidCopyBtn = copyBtn("\u{1F4CB} Copy User ID", String(u.telegram_id), "primary");
  const kbRows = [
    [
      { text: "\u2795 Add Balance", callback_data: `adm:usr:add:${u.telegram_id}`, style: "success" },
      { text: "\u2796 Deduct", callback_data: `adm:usr:sub:${u.telegram_id}`, style: "danger" }
    ]
  ];
  if (uidCopyBtn) kbRows.push([uidCopyBtn]);
  kbRows.push([
    {
      text: u.banned ? "\u2705 Unban User" : "\u{1F6AB} Ban Scammer",
      callback_data: `adm:usr:ban:${u.telegram_id}`,
      style: u.banned ? "success" : "danger"
    }
  ]);
  kbRows.push([{ text: "Back to Users", callback_data: "adm:users", style: "primary" }]);
  const kb = { inline_keyboard: kbRows };
  if (editMsgId) await editMessageText(env, adminId, editMsgId, text, kb);
  else await sendMessage(env, adminId, text, kb);
}
async function checkAndAutoBanFakeSlip(env, targetId, adminId) {
  const adminIds = (env.ADMIN_TELEGRAM_ID || "").split(",").map((s) => s.trim());
  if (adminIds.includes(String(targetId))) return;
  const [rejOrders, rejTopups] = await Promise.all([
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM bot_orders WHERE telegram_id = ? AND status = 'rejected' AND payment_method != 'wallet'"
    ).bind(targetId).first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM bot_topups WHERE telegram_id = ? AND status = 'rejected'"
    ).bind(targetId).first()
  ]);
  const totalRej = (rejOrders?.cnt ?? 0) + (rejTopups?.cnt ?? 0);
  if (totalRej >= 3) {
    await env.DB.prepare("UPDATE bot_users SET banned = 1, updated_at = ? WHERE telegram_id = ?").bind(nowSec(), targetId).run();
    invalidateUserCache(targetId);
    await sendMessage(
      env,
      adminId,
      `<b>\u{1F6E1} Anti-Fake-Slip Shield</b>
User <code>${targetId}</code> \u101E\u100A\u103A \u1015\u103C\u1031\u1005\u102C Reject <b>${totalRej} \u1000\u103C\u102D\u1019\u103A</b> \u1015\u103C\u100A\u1037\u103A\u101E\u103D\u102C\u1038\u101E\u1016\u103C\u1004\u1037\u103A Auto-Ban \u101C\u102F\u1015\u103A\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B`,
      {
        inline_keyboard: [
          [{ text: "\u2705 Unban User", callback_data: `adm:usr:ban:${targetId}`, style: "success" }]
        ]
      }
    );
  }
}
async function showAdminHome(env, chatId, editMsgId) {
  await Promise.all([ensureSupportTicketsTable(env), ensureWarrantyClaimsTable(env)]);
  const [pendingOrders, pendingTopups, openTickets, openWarranties, settings] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_orders WHERE status = 'pending_review'").first(),
    env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_topups WHERE status = 'pending_review'").first(),
    env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_support_tickets WHERE status = 'open'").first(),
    env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_warranty_claims WHERE status = 'reviewing'").first(),
    getSettings(env),
    setUserState(env, chatId, null)
  ]);
  const po = pendingOrders?.cnt ?? 0;
  const pt = pendingTopups?.cnt ?? 0;
  const ptk = openTickets?.cnt ?? 0;
  const pw = openWarranties?.cnt ?? 0;
  const isOnline = settings.admin_online !== "0";
  const autoHoursOn = settings.auto_hours_enabled !== "0";
  const maintOn = settings.maintenance_mode === "1";
  const kpayOn = settings.kpay_enabled !== void 0 ? settings.kpay_enabled !== "0" : isOnline;
  const mmqrOn = settings.mmqr_enabled !== void 0 ? settings.mmqr_enabled !== "0" : !isOnline;
  const text = `<b>Admin Panel</b>${maintOn ? " [\u{1F527} MAINTENANCE]" : ""}
Status: <b>${isOnline ? "\u{1F7E2} Online" : "\u{1F319} Offline"}</b>${autoHoursOn ? " (\u23F0 Auto 9AM-12:30AM)" : ""} \xB7 Shop: <b>${maintOn ? "\u{1F527} Closed" : "\u{1F7E2} Open"}</b>
KBZPay: <b>${kpayOn ? "ON" : "OFF"}</b> \xB7 MMQR: <b>${mmqrOn ? "ON" : "OFF"}</b>
Pending Orders: <b>${po}</b> \xB7 Top-Ups: <b>${pt}</b> \xB7 Tickets: <b>${ptk}</b> \xB7 Warranty: <b>${pw}</b>`;
  const kb = {
    inline_keyboard: [
      [
        {
          text: isOnline ? "\u{1F7E2} Online" : "\u{1F319} Offline",
          callback_data: "adm:tog:online",
          style: isOnline ? "success" : "danger"
        },
        {
          text: maintOn ? "\u{1F527} Maintenance: ON" : "\u{1F527} Maintenance: OFF",
          callback_data: "adm:tog:maint",
          style: maintOn ? "danger" : "primary"
        }
      ],
      [
        { text: `Orders (${po})`, callback_data: "adm:orders", style: po > 0 ? "success" : "primary" },
        { text: `\u{1F4B0} Top-Ups (${pt})`, callback_data: "adm:topups", style: pt > 0 ? "success" : "primary" }
      ],
      [
        { text: "Products", callback_data: "adm:prods:0", style: "primary" },
        { text: "Add Product", callback_data: "adm:prod:add", style: "success" }
      ],
      [
        { text: "Supplier API", callback_data: "adm:sources", style: "success" },
        { text: "FX Rate", callback_data: "adm:fx", style: "primary" }
      ],
      [
        { text: "Payments", callback_data: "adm:pay", style: "primary" },
        { text: "Users", callback_data: "adm:users", style: "primary" }
      ],
      [
        { text: "Broadcast", callback_data: "adm:broadcast", style: "primary" },
        { text: `\u{1F3AB} Tickets (${ptk})`, callback_data: "adm:tickets", style: ptk > 0 ? "success" : "primary" }
      ],
      [
        { text: "Settings", callback_data: "adm:settings", style: "primary" },
        { text: "\u{1FA7A} System Check", callback_data: "adm:health", style: "primary" }
      ],
      [
        { text: `\u{1F6E0} Warranty (${pw})`, callback_data: "adm:wty:list", style: pw > 0 ? "danger" : "primary" },
        { text: "Stats", callback_data: "adm:stats", style: "primary" }
      ],
      [
        { text: "Shop Menu", callback_data: "home:menu", style: "primary" }
      ]
    ]
  };
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, kb);
  else await sendMessage(env, chatId, text, kb);
}
var ORDER_REJECT_PRESETS = {
  slip: "\u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1019\u1019\u103E\u1014\u103A\u1000\u1014\u103A / \u1019\u101B\u103E\u1004\u103A\u1038\u101C\u1004\u103A\u1038\u1015\u102B\u104B \u1015\u103C\u1031\u1005\u102C\u1021\u1019\u103E\u1014\u103A \u1015\u103C\u1014\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B",
  amt: "\u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1015\u1019\u102C\u100F \u1019\u1000\u102D\u102F\u1000\u103A\u100A\u102E\u1015\u102B\u104B \u1000\u103B\u101E\u1004\u1037\u103A\u1004\u103D\u1031\u1021\u1010\u102D\u1021\u1000\u103B \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u1031\u1038\u1015\u102B\u104B",
  dup: "\u1021\u101E\u102F\u1036\u1038\u1015\u103C\u102F\u1015\u103C\u102E\u1038\u101E\u102C\u1038 \u1015\u103C\u1031\u1005\u102C / \u1015\u103C\u1031\u1005\u102C\u1021\u1010\u102F \u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B"
};
var WTY_REJECT_PRESETS = {
  exp: "Warranty \u101E\u1000\u103A\u1010\u1019\u103A\u1038 \u1000\u102F\u1014\u103A\u1006\u102F\u1036\u1038\u101E\u103D\u102C\u1038\u1015\u103C\u102E\u1016\u103C\u1005\u103A\u1015\u102B\u101E\u100A\u103A\u104B",
  rule: "Warranty \u1005\u100A\u103A\u1038\u1000\u1019\u103A\u1038\u1001\u103B\u1000\u103A\u1014\u103E\u1004\u1037\u103A \u1019\u1000\u102D\u102F\u1000\u103A\u100A\u102E\u1015\u102B\u104B",
  info: "Screenshot / Account \u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A \u1019\u1015\u103C\u100A\u1037\u103A\u1005\u102F\u1036\u1015\u102B\u104B \u1015\u103C\u1014\u103A\u101C\u100A\u103A\u1010\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u104B"
};
async function executeTopupReject(env, adminId, topupId, reason) {
  const top = await env.DB.prepare("SELECT * FROM bot_topups WHERE id = ?").bind(topupId).first();
  if (!top) return;
  const finalReason = reason.trim() || "Rejected";
  await env.DB.prepare(
    "UPDATE bot_topups SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ?"
  ).bind(finalReason, nowSec(), top.id).run();
  const topRejKb = {
    inline_keyboard: [
      [{ text: "\u{1F4F8} \u1015\u103C\u1031\u1005\u102C\u1015\u103C\u1014\u103A\u1010\u1004\u103A\u1019\u100A\u103A", callback_data: `top:reslip:${top.id}`, style: "success" }]
    ]
  };
  await Promise.all([
    sendMessage(
      env,
      top.telegram_id,
      `<b>Top-Up Rejected (${escHtml(top.topup_no)})</b>
Amount: <b>${fmtMmk(top.amount)}</b>
Reason: ${escHtml(finalReason)}

\u1015\u103C\u1031\u1005\u102C\u1021\u1019\u103E\u1014\u103A \u1015\u103C\u1014\u103A\u1010\u1004\u103A\u101C\u102D\u102F\u1015\u102B\u1000 \u1021\u1031\u102C\u1000\u103A\u1000 \u1001\u101C\u102F\u1010\u103A\u1000\u102D\u102F \u1014\u103E\u102D\u1015\u103A\u1015\u102B:`,
      topRejKb
    ),
    sendMessage(env, adminId, `Rejected: ${top.topup_no} (${escHtml(finalReason)})`)
  ]);
  await checkAndAutoBanFakeSlip(env, top.telegram_id, adminId);
}
async function executeOrderReject(env, adminChatId, orderId, reason) {
  const order = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(orderId).first();
  if (!order || order.status === "rejected" || order.status === "delivered") {
    await sendMessage(env, adminChatId, "\u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038 Order \u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B");
    return;
  }
  await env.DB.prepare(
    "UPDATE bot_orders SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ?"
  ).bind(reason || "Rejected", nowSec(), order.id).run();
  let refundNote = "";
  const sp = parseSplitMethod(order.payment_method);
  if (order.payment_method === "wallet") {
    await addBalance(env, order.telegram_id, order.total_amount);
    refundNote = `
Wallet Refund: <b>+${fmtMmk(order.total_amount)}</b>`;
  } else if (sp.isSplit && sp.walletUsed > 0) {
    await addBalance(env, order.telegram_id, sp.walletUsed);
    refundNote = `
Wallet Refund: <b>+${fmtMmk(sp.walletUsed)}</b>`;
  }
  const canReslip = order.payment_method !== "wallet" && !sp.isSplit;
  const rejKb = canReslip ? {
    inline_keyboard: [
      [{ text: "\u{1F4F8} \u1015\u103C\u1031\u1005\u102C\u1015\u103C\u1014\u103A\u1010\u1004\u103A\u1019\u100A\u103A", callback_data: `ord:reslip:${order.id}`, style: "success" }]
    ]
  } : void 0;
  await Promise.all([
    sendMessage(
      env,
      order.telegram_id,
      `<b>Order Rejected (${escHtml(order.order_no)})</b>
Reason: ${escHtml(reason || "Rejected by Admin")}${refundNote}` + (canReslip ? `

\u1015\u103C\u1031\u1005\u102C\u1021\u1019\u103E\u1014\u103A \u1015\u103C\u1014\u103A\u1010\u1004\u103A\u101C\u102D\u102F\u1015\u102B\u1000 \u1021\u1031\u102C\u1000\u103A\u1000 \u1001\u101C\u102F\u1010\u103A\u1000\u102D\u102F \u1014\u103E\u102D\u1015\u103A\u1015\u102B:` : ""),
      rejKb
    ),
    sendMessage(env, adminChatId, `Rejected: <code>${escHtml(order.order_no)}</code>`)
  ]);
  if (order.payment_method !== "wallet") {
    await checkAndAutoBanFakeSlip(env, order.telegram_id, adminChatId);
  }
}
async function executeWarrantyReject(env, adminChatId, orderId, reason) {
  const ord = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(orderId).first();
  if (!ord) return;
  const finalReason = reason || "Warranty \u1005\u100A\u103A\u1038\u1000\u1019\u103A\u1038\u1001\u103B\u1000\u103A\u1014\u103E\u1004\u1037\u103A \u1019\u1000\u102D\u102F\u1000\u103A\u100A\u102E\u1015\u102B\u104B";
  await upsertWarrantyClaim(env, ord.id, ord.telegram_id, "rejected", finalReason.slice(0, 150));
  await Promise.all([
    sendMessage(
      env,
      ord.telegram_id,
      `<b>Warranty Claim Update</b>
Order: <code>${escHtml(ord.order_no)}</code>
Status: <b>Rejected</b>
Reason: ${escHtml(finalReason)}`,
      { inline_keyboard: [[{ text: "\u{1F4AC} Support", callback_data: "sup:live", style: "success" }]] }
    ),
    sendMessage(env, adminChatId, `Warranty claim rejected (<code>${escHtml(ord.order_no)}</code>)`)
  ]);
}
function isSuspiciousDeliveryKey(raw) {
  const s = raw.trim();
  if (s.length < 6) return "\u1005\u102C\u101E\u102C\u1038 \u1021\u101B\u1019\u103A\u1038\u1010\u102D\u102F\u1014\u1031\u1015\u102B\u101E\u100A\u103A (\u1005\u102C\u101C\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038\u1021\u1031\u102C\u1000\u103A)";
  if (/^ORD-[A-Z0-9]+$/i.test(s)) return "Order ID (ORD-...) \u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A \u2014 Account/Key \u1019\u101F\u102F\u1010\u103A\u1015\u102B";
  if (/^(\+?959|09)\d{7,9}$/.test(s.replace(/[\s\-]/g, ""))) return "\u1016\u102F\u1014\u103A\u1038\u1014\u1036\u1015\u102B\u1010\u103A \u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A \u2014 Account/Key \u1019\u101F\u102F\u1010\u103A\u1015\u102B";
  return null;
}
async function deliverWarrantyReplacement(env, adminChatId, ord, keyText) {
  await Promise.all([
    env.DB.prepare("UPDATE bot_orders SET delivered_key = ?, updated_at = ? WHERE id = ?").bind(keyText, nowSec(), ord.id).run(),
    upsertWarrantyClaim(env, ord.id, ord.telegram_id, "replaced", "Replaced with new key")
  ]);
  const wtySettings = await getSettings(env);
  const protectWty = wtySettings.protect_delivery !== "0";
  await Promise.all([
    sendMessage(
      env,
      ord.telegram_id,
      `<b>\u{1F501} Warranty Replacement Delivered</b>
Order: <code>${escHtml(ord.order_no)}</code>
Product: ${escHtml(ord.product_name)}

<b>New Account / Key (Tap to Reveal \u{1F512}):</b>
${formatProtectedKeyHtml(keyText)}`,
      {
        inline_keyboard: [
          ...buildCredentialCopyRows(keyText),
          ...extractTotpSecret(keyText) ? [[{ text: "\u{1F510} Get 2FA Code", callback_data: `ord:2fa:${ord.id}`, style: "primary" }]] : [],
          [{ text: "My Orders", callback_data: "orders:list:0", style: "primary" }]
        ]
      },
      { message_effect_id: EFFECT_CELEBRATION, ...protectWty ? { protect_content: true } : {} }
    ),
    sendMessage(env, adminChatId, `Replacement sent for <code>${escHtml(ord.order_no)}</code>`)
  ]);
}
async function deliverOrderToCustomer(env, order, keyText, adminChatId) {
  const now = nowSec();
  const [prod, delSettings] = await Promise.all([
    env.DB.prepare("SELECT * FROM bot_products WHERE id = ?").bind(order.product_id).first(),
    getSettings(env),
    env.DB.prepare(
      "UPDATE bot_orders SET status = 'delivered', delivered_key = ?, updated_at = ? WHERE id = ?"
    ).bind(keyText, now, order.id).run()
  ]);
  const protectOn = delSettings.protect_delivery !== "0";
  if (prod && prod.delivery_type !== "stock") {
    await env.DB.prepare(
      "UPDATE bot_products SET stock = MAX(0, stock - ?), updated_at = ? WHERE id = ?"
    ).bind(order.quantity, now, prod.id).run();
    invalidateProductsCache();
  }
  let customerMsg = `<b>Order Delivered</b>
Order: <code>${escHtml(order.order_no)}</code>
Product: ${escHtml(order.product_name)} x${order.quantity}

<b>Account / Key (Tap to Reveal \u{1F512}):</b>
${formatProtectedKeyHtml(keyText)}`;
  if (prod?.warranty) customerMsg += `

Warranty: ${escHtml(prod.warranty)}`;
  if (prod?.description) customerMsg += `

${escHtml(prod.description)}`;
  if (prod?.usage_guide) customerMsg += `

<b>\u1021\u101E\u102F\u1036\u1038\u1015\u103C\u102F\u1014\u100A\u103A\u1038:</b>
${escHtml(prod.usage_guide)}`;
  await Promise.all([
    sendMessage(
      env,
      order.telegram_id,
      customerMsg,
      {
        inline_keyboard: [
          ...buildCredentialCopyRows(keyText),
          ...extractTotpSecret(keyText) ? [[{ text: "\u{1F510} Get 2FA Code", callback_data: `ord:2fa:${order.id}`, style: "primary" }]] : [],
          [
            { text: "My Orders", callback_data: "orders:list:0", style: "primary" },
            { text: "Shop", callback_data: "shop:cats", style: "primary" }
          ]
        ]
      },
      { message_effect_id: EFFECT_CELEBRATION, ...protectOn ? { protect_content: true } : {} }
    ),
    sendMessage(env, adminChatId, `Delivered: <code>${escHtml(order.order_no)}</code>`)
  ]);
}
async function handleAdminReplyMessage(env, msg, adminId) {
  const replyId = msg.reply_to_message?.message_id;
  if (!replyId) return false;
  const text = (msg.text || msg.caption || "").trim();
  const photoId = msg.photo?.length ? msg.photo[msg.photo.length - 1].file_id : void 0;
  const order = await env.DB.prepare(
    "SELECT * FROM bot_orders WHERE admin_msg_id = ? AND status IN ('pending_review', 'approved') LIMIT 1"
  ).bind(replyId).first();
  if (order && text) {
    await deliverOrderToCustomer(env, order, text, adminId);
    return true;
  }
  const sup = await env.DB.prepare(
    "SELECT telegram_id FROM bot_support_messages WHERE admin_msg_id = ? LIMIT 1"
  ).bind(replyId).first();
  if (sup) {
    const body = `<b>Admin Support:</b>${text ? `
${escHtml(text)}` : ""}`;
    const replyKb = {
      inline_keyboard: [
        [
          { text: "\u{1F4AC} \u1011\u1015\u103A\u1019\u1031\u1038\u101B\u1014\u103A", callback_data: "sup:live", style: "success" },
          { text: "Home", callback_data: "home:menu", style: "primary" }
        ]
      ]
    };
    if (photoId) await sendPhoto(env, sup.telegram_id, photoId, body, replyKb);
    else await sendMessage(env, sup.telegram_id, body, replyKb);
    void reactMessage(env, msg.chat.id, msg.message_id, "\u{1F44D}");
    await ensureSupportTicketsTable(env);
    await env.DB.prepare("UPDATE bot_support_tickets SET status = 'resolved', updated_at = ? WHERE telegram_id = ? AND status = 'open'").bind(nowSec(), sup.telegram_id).run();
    await sendMessage(env, adminId, `Reply \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E (<code>${sup.telegram_id}</code>) \xB7 Ticket Resolved \u2705`);
    return true;
  }
  return false;
}
var ORDER_PING_PRESETS = [
  {
    label: "\u{1F4E7} Invite \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038 (Spam \u1005\u1005\u103A\u1015\u102B)",
    text: "Invite \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u1001\u1004\u103A\u1017\u103B\u102C\u104B Gmail Inbox \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A Spam / Promotions folder \u1011\u1032\u1019\u103E\u102C \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104B"
  },
  {
    label: "\u23F3 Supplier \u1001\u100F\u1005\u1031\u102C\u1004\u1037\u103A\u1015\u1031\u1038\u1015\u102B",
    text: "Supplier \u1018\u1000\u103A\u1000 Order \u1000\u102D\u102F \u1006\u1031\u102C\u1004\u103A\u101B\u103D\u1000\u103A\u1014\u1031\u1015\u102B\u1010\u101A\u103A\u1001\u1004\u103A\u1017\u103B\u102C\u104B \u1001\u100F\u101C\u1031\u102C\u1000\u103A \u1005\u1031\u102C\u1004\u1037\u103A\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104A \u101B\u1010\u102C\u1014\u1032\u1037 \u1001\u103B\u1000\u103A\u1001\u103B\u1004\u103A\u1038\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A\u104B"
  },
  {
    label: "\u{1F50D} \u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A\u1011\u1015\u103A\u1005\u1005\u103A\u101B\u1014\u103A",
    text: "\u1012\u102E Order \u1021\u1010\u103D\u1000\u103A \u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A\u1021\u1014\u100A\u103A\u1038\u1004\u101A\u103A \u1011\u1015\u103A\u1005\u1005\u103A\u1016\u102D\u102F\u1037\u101B\u103E\u102D\u101C\u102D\u102F\u1037 Support \u1000\u1014\u1031 \u1010\u1005\u103A\u1001\u103B\u1000\u103A\u1015\u103C\u1014\u103A\u1006\u1000\u103A\u101E\u103D\u101A\u103A\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104B"
  }
];
async function sendOrderBuyerPing(env, adminId, order, text, photoId) {
  const header = `<b>\u{1F4E9} Order Update (<code>${escHtml(order.order_no)}</code>)</b>
Product: <b>${escHtml(order.product_name)}</b> x${order.quantity}`;
  const body = text ? `${header}

${escHtml(text)}` : header;
  const buyerKb = {
    inline_keyboard: [
      [
        { text: "\u{1F4AC} Support \u1006\u1000\u103A\u101E\u103D\u101A\u103A\u101B\u1014\u103A", callback_data: "sup:live", style: "success" },
        { text: "\u{1F4E6} My Orders", callback_data: "orders:list:0", style: "primary" }
      ]
    ]
  };
  const sent = photoId ? await sendPhoto(env, order.telegram_id, photoId, body, buyerKb) : await sendMessage(env, order.telegram_id, body, buyerKb);
  const uname = order.username ? `@${escHtml(order.username)}` : `ID ${order.telegram_id}`;
  await sendMessage(
    env,
    adminId,
    sent ? `\u2705 <code>${escHtml(order.order_no)}</code> \u101D\u101A\u103A\u101E\u1030 (${uname}) \u1006\u102E \u1005\u102C\u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B` : `\u26A0\uFE0F <code>${escHtml(order.order_no)}</code> \u101D\u101A\u103A\u101E\u1030 (${uname}) \u1006\u102E \u1005\u102C\u1015\u102D\u102F\u1037\u1019\u101B\u1015\u102B (Bot \u1000\u102D\u102F Block \u1011\u102C\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A)\u104B`,
    {
      inline_keyboard: [
        [{ text: `\u{1F4E6} Back to ${order.order_no}`, callback_data: `adm:ord:view:${order.id}`, style: "primary" }]
      ]
    }
  );
}
async function showAdminOrderDetail(env, adminId, orderId, editMsgId) {
  const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(orderId).first();
  if (!o) {
    await sendMessage(env, adminId, "Order \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
    return;
  }
  const [prodMeta, adminNote, targetEmail] = await Promise.all([
    env.DB.prepare(
      "SELECT s.name AS source_name FROM bot_products p LEFT JOIN bot_sources s ON p.source_id = s.id WHERE p.id = ?"
    ).bind(o.product_id).first(),
    getAdminOrderNote(env, o.id),
    getOrderTargetEmail(env, o.id)
  ]);
  const supplierLabel = prodMeta?.source_name ? escHtml(prodMeta.source_name) : "Manual / Pre-Stock";
  const profit = Math.max(0, o.total_amount - o.cost_total);
  const uname = o.username ? `@${escHtml(o.username)}` : `ID ${o.telegram_id}`;
  let text = `<b>Order Details: <code>${escHtml(o.order_no)}</code></b>
Status: <b>${escHtml(o.status.toUpperCase())}</b>
\u{1F552} ${fmtMmtDateTimeWithAge(o.created_at)}
Customer: ${uname} (<code>${o.telegram_id}</code>)
Product: <b>${escHtml(o.product_name)}</b> x${o.quantity}
Supplier: <b>${supplierLabel}</b>
Total: <b>${fmtMmk(o.total_amount)}</b> (${escHtml(o.payment_method.toUpperCase())})
Cost: ${fmtMmk(o.cost_total)} \xB7 Profit: <b>+${fmtMmk(profit)}</b>` + (o.txn_ref ? `
Ref: <code>${escHtml(o.txn_ref)}</code>` : "") + (targetEmail ? `
\u{1F4E7} Target Email: <code>${escHtml(targetEmail)}</code>` : "");
  if (adminNote) {
    text += `

<b>\u{1F4DD} Admin Note (Private):</b>
<i>${escHtml(adminNote)}</i>`;
  }
  if (o.delivered_key) {
    text += `

<b>Delivered Key / Account:</b>
<code>${escHtml(o.delivered_key)}</code>`;
  } else if (o.reject_reason) {
    text += `

Reject Reason: ${escHtml(o.reject_reason)}`;
  }
  const rows = [];
  if (o.delivered_key) {
    rows.push([{ text: "\u{1F4E4} Re-Send Key to Customer", callback_data: `adm:ord:resend:${o.id}`, style: "success" }]);
  }
  if (o.status === "delivered" || o.status === "approved") {
    rows.push([{ text: "\u{1F4B8} Refund to Wallet", callback_data: `adm:ord:refask:${o.id}`, style: "danger" }]);
  }
  if (o.status === "pending_review" || o.status === "approved") {
    rows.push([
      { text: "Approve", callback_data: `adm:ord:ok:${o.id}`, style: "success" },
      { text: "Reject", callback_data: `adm:ord:no:${o.id}`, style: "danger" }
    ]);
  }
  if (o.slip_file_id) {
    rows.push([{ text: "\u{1F5BC}\uFE0F View Payment Slip", callback_data: `adm:ord:slip:${o.id}`, style: "primary" }]);
  }
  rows.push([
    { text: "\u{1F4E9} Message Buyer", callback_data: `adm:ord:ping:${o.id}`, style: "primary" },
    { text: adminNote ? "\u{1F4DD} Edit Note" : "\u{1F4DD} Add Note", callback_data: `adm:ord:note:${o.id}`, style: "primary" }
  ]);
  const emailCopy = targetEmail ? copyBtn("\u{1F4CB} Copy Target Email", targetEmail, "primary") : null;
  if (emailCopy) rows.push([emailCopy]);
  const oidCopy = copyBtn("\u{1F516} Copy Order ID", o.order_no, "primary");
  if (oidCopy) rows.push([oidCopy]);
  rows.push([
    { text: "\u{1F50E} Find Another", callback_data: "adm:ord:find", style: "primary" },
    { text: "Back", callback_data: "adm:orders", style: "primary" }
  ]);
  const kb = { inline_keyboard: rows };
  if (editMsgId) await editMessageText(env, adminId, editMsgId, text, kb);
  else await sendMessage(env, adminId, text, kb);
}
async function handleAdminCallback(env, cb, admin, settings) {
  const data = cb.data || "";
  if (!data.startsWith("adm:")) return false;
  const msgId = cb.message?.message_id;
  if (data === "adm:home") {
    invalidateProductsCache();
    await showAdminHome(env, admin.telegram_id, msgId);
    return true;
  }
  if (data === "adm:health") {
    void sendChatAction(env, admin.telegram_id, "typing");
    const t0 = Date.now();
    await ensureSupportTicketsTable(env);
    const lockCutoff = nowSec() - 900;
    const [wh, uCnt, pCnt, oCnt, sCnt, tCnt, lockCnt, lastSync, bankSmsCnt] = await Promise.all([
      getWebhookInfo(env),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_users").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt, SUM(CASE WHEN active = 1 AND stock > 0 THEN 1 ELSE 0 END) AS live FROM bot_products").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_orders").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_sources WHERE active = 1").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_support_tickets WHERE status = 'open'").first(),
      env.DB.prepare("SELECT COALESCE(SUM(quantity), 0) AS qty FROM bot_orders WHERE status = 'pending_payment' AND created_at > ?").bind(lockCutoff).first(),
      env.DB.prepare("SELECT MAX(last_synced_at) AS ts FROM bot_sources WHERE active = 1").first(),
      getRecentBankSmsCount(env)
    ]);
    const dbMs = Date.now() - t0;
    const whStatus = wh.ok ? wh.last_error_message ? `\u26A0\uFE0F Error: ${escHtml(wh.last_error_message.slice(0, 80))}` : `\u{1F7E2} OK (Pending: ${wh.pending_update_count ?? 0})` : "\u{1F534} Check Failed";
    const mmStatus = isMmPayConfigured(env) ? isMmPaySandbox(env) ? "\u{1F7E1} Sandbox" : "\u{1F7E2} Live" : "\u26AA Manual";
    const aiStatus = env.AI ? "\u{1F7E2} Bound (Free 10K/day)" : "\u26AA Not Bound";
    const lockStatus = env.STOCK_LOCKER ? "\u{1F7E2} Durable Object (SQLite)" : "\u{1F7E1} D1 Fallback";
    const wfStatus = env.SUPPLIER_RETRY_WORKFLOW ? "\u{1F7E2} Bound (Free 3K steps/d)" : "\u26AA Not Bound";
    const syncAgo = lastSync?.ts ? `${Math.max(1, Math.round((nowSec() - lastSync.ts) / 60))}m ago` : "Never";
    const text = `<b>\u{1FA7A} System Health Check</b>

<b>Webhook:</b> ${whStatus}
<b>D1 Database:</b> \u{1F7E2} OK (${dbMs}ms)
\u2022 Users: <b>${uCnt?.cnt ?? 0}</b> \xB7 Orders: <b>${oCnt?.cnt ?? 0}</b>
\u2022 Products: <b>${pCnt?.live ?? 0}</b> live / ${pCnt?.cnt ?? 0} total
\u2022 Active 15m Stock Locks: <b>${lockCnt?.qty ?? 0}</b>
\u2022 Open Support Tickets: <b>${tCnt?.cnt ?? 0}</b>

<b>Suppliers:</b> ${sCnt?.cnt ?? 0} active (Last Sync: ${syncAgo})
<b>MyanMyanPay:</b> ${mmStatus}
<b>Workers AI:</b> ${aiStatus}
<b>Stock Lock:</b> ${lockStatus}
<b>Workflows:</b> ${wfStatus}
<b>Bank SMS:</b> ${bankSmsCnt > 0 ? `\u{1F7E2} Active (${bankSmsCnt} in 7d)` : "\u26AA Ready (/webhooks/bank-sms)"}
<b>Edge Cache:</b> \u{1F7E2} Active (5m TTL)
<b>Rate Limiter:</b> \u{1F7E2} Silent Shield ON`;
    await editMessageText(env, admin.telegram_id, msgId, text, {
      inline_keyboard: [
        [
          { text: "\u{1F504} Refresh", callback_data: "adm:health", style: "success" },
          { text: "Back", callback_data: "adm:home", style: "primary" }
        ]
      ]
    });
    return true;
  }
  if (data === "adm:tickets") {
    await ensureSupportTicketsTable(env);
    const rows = await env.DB.prepare(
      "SELECT * FROM bot_support_tickets WHERE status = 'open' ORDER BY created_at ASC LIMIT 10"
    ).all();
    if (!rows.results.length) {
      await editMessageText(env, admin.telegram_id, msgId, "\u{1F3AB} <b>Pending Support Tickets</b>\n\n\u1019\u1016\u103C\u1031\u101B\u101E\u1031\u1038\u1010\u1032\u1037 Support Ticket \u1019\u101B\u103E\u102D\u1015\u102B\u104B", {
        inline_keyboard: [[{ text: "Back", callback_data: "adm:home", style: "primary" }]]
      });
      return true;
    }
    const buttons = rows.results.map((t) => {
      const who = t.username ? `@${t.username}` : t.first_name || `ID ${t.telegram_id}`;
      const preview = (t.message_text || "[Photo]").replace(/\s+/g, " ").slice(0, 22);
      return [
        {
          text: `#${t.id} \xB7 ${who} \u2014 ${preview}`,
          callback_data: `adm:tkt:view:${t.id}`,
          style: "primary"
        },
        { text: "\u2705", callback_data: `adm:tkt:close:${t.id}`, style: "success" }
      ];
    });
    buttons.push([{ text: "Back", callback_data: "adm:home", style: "primary" }]);
    await editMessageText(
      env,
      admin.telegram_id,
      msgId,
      `\u{1F3AB} <b>Pending Support Tickets (${rows.results.length})</b>

\u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 \u1016\u1010\u103A/\u1015\u103C\u1014\u103A\u1016\u103C\u1031\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A (\u2705 \u1014\u103E\u102D\u1015\u103A\u101C\u103B\u103E\u1004\u103A Resolved \u1016\u103C\u1005\u103A\u1015\u102B\u1019\u100A\u103A)`,
      { inline_keyboard: buttons }
    );
    return true;
  }
  if (data.startsWith("adm:tkt:view:")) {
    await ensureSupportTicketsTable(env);
    const tid = Number(data.split(":")[3]);
    const t = await env.DB.prepare("SELECT * FROM bot_support_tickets WHERE id = ?").bind(tid).first();
    if (!t) {
      await sendMessage(env, admin.telegram_id, "Ticket \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
      return true;
    }
    const who = t.username ? `@${escHtml(t.username)}` : escHtml(t.first_name || "Customer");
    const caption = `<b>\u{1F3AB} Ticket #${t.id}</b> (${escHtml(t.status.toUpperCase())})
Customer: ${who} (<code>${t.telegram_id}</code>)

${escHtml(t.message_text || "[Photo]")}`;
    const tUidBtn = copyBtn("\u{1F4CB} Copy User ID", String(t.telegram_id), "primary");
    const tKbRows = [
      [
        { text: "\u{1F4AC} Reply", callback_data: `adm:tkt:reply:${t.id}`, style: "primary" },
        { text: "\u{1F440} Checking", callback_data: `adm:tkt:ack:${t.id}`, style: "primary" }
      ],
      [
        { text: "\u2705 Mark Resolved", callback_data: `adm:tkt:close:${t.id}`, style: "success" }
      ]
    ];
    if (tUidBtn) tKbRows.push([tUidBtn]);
    tKbRows.push([{ text: "Back to Tickets", callback_data: "adm:tickets", style: "primary" }]);
    const kb = { inline_keyboard: tKbRows };
    if (t.photo_file_id) {
      await sendPhoto(env, admin.telegram_id, t.photo_file_id, caption, kb);
    } else if (msgId) {
      await editMessageText(env, admin.telegram_id, msgId, caption, kb);
    } else {
      await sendMessage(env, admin.telegram_id, caption, kb);
    }
    return true;
  }
  if (data.startsWith("adm:tkt:reply:")) {
    await ensureSupportTicketsTable(env);
    const tid = Number(data.split(":")[3]);
    const t = await env.DB.prepare("SELECT * FROM bot_support_tickets WHERE id = ?").bind(tid).first();
    if (!t) return true;
    await setUserState(env, admin.telegram_id, {
      action: "admin_reply_ticket",
      ticketId: t.id,
      targetId: t.telegram_id
    });
    const who = t.username ? `@${escHtml(t.username)}` : `ID ${t.telegram_id}`;
    await sendMessage(
      env,
      admin.telegram_id,
      `<b>\u{1F4AC} Reply to Ticket #${t.id} (${who})</b>
\u1015\u103C\u1014\u103A\u1016\u103C\u1031\u1019\u101A\u1037\u103A \u1005\u102C \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1015\u102F\u1036 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "adm:tickets", style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("adm:tkt:ack:")) {
    await ensureSupportTicketsTable(env);
    const tid = Number(data.split(":")[3]);
    const t = await env.DB.prepare("SELECT * FROM bot_support_tickets WHERE id = ?").bind(tid).first();
    if (!t) {
      await sendMessage(env, admin.telegram_id, "Ticket \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
      return true;
    }
    await Promise.all([
      sendMessage(
        env,
        t.telegram_id,
        `\u{1F440} <b>Ticket #${t.id} Update</b>
Admin \u1019\u103E \u101E\u1004\u1037\u103A Ticket \u1000\u102D\u102F \u101C\u1000\u103A\u1001\u1036\u1005\u1005\u103A\u1006\u1031\u1038\u1015\u1031\u1038\u1014\u1031\u1015\u102B\u1015\u103C\u102E \u2014 \u1001\u100F\u1005\u1031\u102C\u1004\u1037\u103A\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104A \u1021\u1016\u103C\u1031\u101B\u1010\u102C\u1014\u1032\u1037 \u1001\u103B\u1000\u103A\u1001\u103B\u1004\u103A\u1038\u1015\u103C\u1014\u103A\u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u1000\u103C\u102C\u1038\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A\u104B`
      ),
      sendMessage(
        env,
        admin.telegram_id,
        `\u{1F440} Ticket #${t.id} \u101D\u101A\u103A\u101E\u1030\u1006\u102E "\u1005\u1005\u103A\u1006\u1031\u1038\u1015\u1031\u1038\u1014\u1031\u1015\u102B\u1015\u103C\u102E" \u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u1000\u103C\u102C\u1038\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E (Ticket Open \u1006\u1000\u103A\u1011\u102C\u1038\u1015\u102B\u1010\u101A\u103A)\u104B`,
        { inline_keyboard: [[{ text: "\u{1F3AB} Tickets", callback_data: "adm:tickets", style: "primary" }]] }
      )
    ]);
    return true;
  }
  if (data.startsWith("adm:tkt:close:")) {
    await ensureSupportTicketsTable(env);
    const tid = Number(data.split(":")[3]);
    await env.DB.prepare("UPDATE bot_support_tickets SET status = 'resolved', updated_at = ? WHERE id = ?").bind(nowSec(), tid).run();
    await sendMessage(env, admin.telegram_id, `\u2705 Ticket #${tid} \u1000\u102D\u102F Resolved \u1019\u103E\u1010\u103A\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B`, {
      inline_keyboard: [[{ text: "\u{1F3AB} Tickets", callback_data: "adm:tickets", style: "primary" }]]
    });
    return true;
  }
  if (data === "adm:topups") {
    const rows = await env.DB.prepare(
      "SELECT * FROM bot_topups WHERE status = 'pending_review' ORDER BY created_at ASC LIMIT 10"
    ).all();
    if (!rows.results.length) {
      await editMessageText(env, admin.telegram_id, msgId, "\u2705 Pending Top-Up \u1019\u101B\u103E\u102D\u1015\u102B\u104B", {
        inline_keyboard: [[{ text: "Back", callback_data: "adm:home", style: "primary" }]]
      });
      return true;
    }
    const lines = [`<b>\u{1F4B0} Pending Top-Ups (${rows.results.length})</b>`];
    const buttons = [];
    for (const t of rows.results) {
      const uname = t.username ? `@${escHtml(t.username)}` : `ID ${t.telegram_id}`;
      lines.push(
        `\u2022 <code>${escHtml(t.topup_no)}</code> \xB7 <b>${fmtMmk(t.amount)}</b> (${escHtml(t.payment_method.toUpperCase())})
  ${uname}` + (t.txn_ref ? ` \xB7 Ref: <code>${escHtml(t.txn_ref)}</code>` : "")
      );
      const rowBtns = [
        { text: `\u2705 ${t.topup_no}`, callback_data: `adm:top:ok:${t.id}`, style: "success" },
        { text: "\u274C Reject", callback_data: `adm:top:no:${t.id}`, style: "danger" }
      ];
      if (t.slip_file_id) {
        rowBtns.push({ text: "\u{1F5BC}\uFE0F Slip", callback_data: `adm:top:slip:${t.id}`, style: "primary" });
      }
      buttons.push(rowBtns);
    }
    buttons.push([{ text: "Back", callback_data: "adm:home", style: "primary" }]);
    await editMessageText(env, admin.telegram_id, msgId, lines.join("\n\n"), {
      inline_keyboard: buttons
    });
    return true;
  }
  if (data.startsWith("adm:wty:img:")) {
    const oid = Number(data.split(":")[3]);
    await ensureWarrantyClaimsTable(env);
    const [o, claim] = await Promise.all([
      env.DB.prepare("SELECT id, order_no, product_name FROM bot_orders WHERE id = ?").bind(oid).first(),
      env.DB.prepare("SELECT photo_file_id, note FROM bot_warranty_claims WHERE order_id = ?").bind(oid).first()
    ]);
    if (!claim?.photo_file_id) {
      await sendMessage(env, admin.telegram_id, "\u1012\u102E Warranty Claim \u1021\u1010\u103D\u1000\u103A \u101E\u102D\u1019\u103A\u1038\u1011\u102C\u1038\u1010\u1032\u1037 Error Screenshot \u1019\u101B\u103E\u102D\u1015\u102B\u104B");
      return true;
    }
    const cap = `<b>\u{1F5BC}\uFE0F Warranty Error Screenshot \u2014 ${escHtml(o?.order_no || `#${oid}`)}</b>
` + (o?.product_name ? `Product: <b>${escHtml(o.product_name)}</b>
` : "") + (claim.note ? `Error: ${escHtml(claim.note)}` : "");
    await sendPhoto(env, admin.telegram_id, claim.photo_file_id, cap, {
      inline_keyboard: [
        [{ text: "Back to Warranty", callback_data: "adm:wty:list", style: "primary" }]
      ]
    });
    return true;
  }
  if (data === "adm:wty:list") {
    await ensureWarrantyClaimsTable(env);
    const claims = await env.DB.prepare(
      `SELECT w.order_id, w.note, w.updated_at, o.order_no, o.product_name, o.username, o.telegram_id
       FROM bot_warranty_claims w
       JOIN bot_orders o ON o.id = w.order_id
       WHERE w.status = 'reviewing'
       ORDER BY w.updated_at ASC
       LIMIT 10`
    ).all();
    if (!claims.results.length) {
      await editMessageText(env, admin.telegram_id, msgId, "\u2705 \u1019\u1016\u103C\u1031\u101B\u103E\u1004\u103A\u1038\u101B\u101E\u1031\u1038\u1010\u1032\u1037 Warranty Claim \u1019\u101B\u103E\u102D\u1015\u102B\u104B", {
        inline_keyboard: [[{ text: "Back", callback_data: "adm:home", style: "primary" }]]
      });
      return true;
    }
    const buttons = [
      ...claims.results.map((c) => [
        {
          text: `\u{1F6E0} ${c.order_no} \xB7 ${c.product_name.slice(0, 18)}`,
          callback_data: `adm:wty:open:${c.order_id}`,
          style: "danger"
        }
      ]),
      [{ text: "Back", callback_data: "adm:home", style: "primary" }]
    ];
    await editMessageText(
      env,
      admin.telegram_id,
      msgId,
      `<b>\u{1F6E0} Open Warranty Claims (${claims.results.length})</b>
\u1005\u1005\u103A\u1006\u1031\u1038\u1016\u103C\u1031\u101B\u103E\u1004\u103A\u1038\u101B\u1014\u103A \u1041 \u1001\u102F\u101B\u103D\u1031\u1038\u1014\u103E\u102D\u1015\u103A\u1015\u102B:`,
      { inline_keyboard: buttons }
    );
    return true;
  }
  if (data.startsWith("adm:wty:open:")) {
    const oid = Number(data.split(":")[3]);
    await ensureWarrantyClaimsTable(env);
    const [o, claim] = await Promise.all([
      env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first(),
      env.DB.prepare("SELECT * FROM bot_warranty_claims WHERE order_id = ?").bind(oid).first()
    ]);
    if (!o) {
      await sendMessage(env, admin.telegram_id, "Order \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
      return true;
    }
    const uname = o.username ? `@${escHtml(o.username)}` : `ID ${o.telegram_id}`;
    const supCopyText = `Warranty Claim | Order: ${o.order_no} | Product: ${o.product_name.slice(0, 48)} | Account: ${(o.delivered_key || "-").replace(/\s+/g, " ").trim().slice(0, 72)} | Error: ${(claim?.note || "-").replace(/\s+/g, " ").trim().slice(0, 64)}`.slice(0, 250);
    const supCopyBtn = copyBtn("\u{1F4CB} Copy for Supplier", supCopyText, "primary");
    const rows = [
      [{ text: "\u{1F501} Replace (\u1021\u101E\u1005\u103A\u1015\u103C\u1014\u103A\u1015\u1031\u1038)", callback_data: `adm:wty:rep:${o.id}`, style: "success" }],
      [
        { text: "\u{1F4B8} Refund Wallet", callback_data: `adm:wty:ref:${o.id}`, style: "primary" },
        { text: "\u274C Reject Claim", callback_data: `adm:wty:rej:${o.id}`, style: "danger" }
      ],
      ...claim?.photo_file_id ? [[{ text: "\u{1F5BC}\uFE0F View Error Screenshot", callback_data: `adm:wty:img:${o.id}`, style: "primary" }]] : [],
      ...supCopyBtn ? [[supCopyBtn]] : [],
      [
        { text: "\u{1F4E6} View Order", callback_data: `adm:ord:view:${o.id}`, style: "primary" },
        { text: "Back to Warranty", callback_data: "adm:wty:list", style: "primary" }
      ]
    ];
    const body = `<b>\u{1F6E0} Warranty Claim \u2014 <code>${escHtml(o.order_no)}</code></b>
Customer: ${uname} (<code>${o.telegram_id}</code>)
Product: <b>${escHtml(o.product_name)}</b> x${o.quantity}
Paid: <b>${fmtMmk(o.total_amount)}</b>
\u{1F552} ${fmtMmtDateTimeWithAge(o.created_at)}
Claim Status: <b>${escHtml((claim?.status || "reviewing").toUpperCase())}</b>` + (claim?.note ? `

<b>Error Note:</b>
${escHtml(claim.note)}` : "") + (o.delivered_key ? `

<b>Original Key:</b>
<code>${escHtml(o.delivered_key.slice(0, 250))}</code>` : "");
    await editMessageText(env, admin.telegram_id, msgId, body, { inline_keyboard: rows });
    return true;
  }
  if (data === "adm:orders" || data.startsWith("adm:orders:f:")) {
    const filter = data.startsWith("adm:orders:f:") ? data.split(":")[3] : "all";
    const allPending = await env.DB.prepare(
      "SELECT * FROM bot_orders WHERE status = 'pending_review' ORDER BY created_at ASC LIMIT 40"
    ).all();
    const list = allPending.results;
    const matchFilter = (o) => {
      const m = (o.payment_method || "").toLowerCase();
      if (filter === "kpay") return m === "kpay";
      if (filter === "mmqr") return m === "mmqr";
      if (filter === "wallet") return m === "wallet" || m.startsWith("split_");
      return true;
    };
    const kpayCount = list.filter((o) => (o.payment_method || "").toLowerCase() === "kpay").length;
    const mmqrCount = list.filter((o) => (o.payment_method || "").toLowerCase() === "mmqr").length;
    const walCount = list.filter((o) => {
      const m = (o.payment_method || "").toLowerCase();
      return m === "wallet" || m.startsWith("split_");
    }).length;
    const filtered = list.filter(matchFilter).slice(0, 10);
    const filterRow1 = [
      { text: `${filter === "all" ? "\u2022 " : ""}All (${list.length})`, callback_data: "adm:orders:f:all", style: filter === "all" ? "success" : "primary" },
      { text: `${filter === "kpay" ? "\u2022 " : ""}\u{1F535} KPay (${kpayCount})`, callback_data: "adm:orders:f:kpay", style: filter === "kpay" ? "success" : "primary" }
    ];
    const filterRow2 = [
      { text: `${filter === "mmqr" ? "\u2022 " : ""}\u{1F7E3} MMQR (${mmqrCount})`, callback_data: "adm:orders:f:mmqr", style: filter === "mmqr" ? "success" : "primary" },
      { text: `${filter === "wallet" ? "\u2022 " : ""}\u{1F4B3} Split/Wallet (${walCount})`, callback_data: "adm:orders:f:wallet", style: filter === "wallet" ? "success" : "primary" }
    ];
    if (!filtered.length) {
      const lbl = filter === "kpay" ? "KPay " : filter === "mmqr" ? "MMQR " : filter === "wallet" ? "Split/Wallet " : "";
      await editMessageText(env, admin.telegram_id, msgId, `Pending ${lbl}Order \u1019\u101B\u103E\u102D\u1015\u102B\u104B`, {
        inline_keyboard: [
          filterRow1,
          filterRow2,
          [
            { text: "\u{1F50E} Find Order", callback_data: "adm:ord:find", style: "primary" },
            { text: "\u{1F9F9} Clear Expired", callback_data: "adm:ord:cleanexp", style: "danger" }
          ],
          [{ text: "Back", callback_data: "adm:home", style: "primary" }]
        ]
      });
      return true;
    }
    const filterLabel = filter === "kpay" ? " \xB7 \u{1F535} KPay" : filter === "mmqr" ? " \xB7 \u{1F7E3} MMQR" : filter === "wallet" ? " \xB7 \u{1F4B3} Split/Wallet" : "";
    const buttons = [
      filterRow1,
      filterRow2,
      [
        { text: "\u{1F50E} Find Order", callback_data: "adm:ord:find", style: "primary" },
        { text: "\u{1F9F9} Clear Expired", callback_data: "adm:ord:cleanexp", style: "danger" }
      ],
      ...filtered.map((o) => [
        {
          text: `${o.order_no} \xB7 ${o.product_name.slice(0, 16)} (${Math.round(o.total_amount).toLocaleString("en-US")} Ks)`,
          callback_data: `adm:ord:ok:${o.id}`,
          style: "success"
        },
        { text: "Reject", callback_data: `adm:ord:no:${o.id}`, style: "danger" }
      ]),
      [{ text: "Back", callback_data: "adm:home", style: "primary" }]
    ];
    await editMessageText(
      env,
      admin.telegram_id,
      msgId,
      `<b>Pending Orders (${filtered.length})${filterLabel}</b>`,
      { inline_keyboard: buttons }
    );
    return true;
  }
  if (data === "adm:ord:cleanexp") {
    const { cleared, refundedSplits } = await clearExpiredUnpaidOrders(env);
    const msgText = cleared > 0 ? `\u{1F9F9} <b>Expired Unpaid Orders Cleared: ${cleared}</b>
\u1041\u1045 \u1019\u102D\u1014\u1005\u103A\u1000\u103B\u1031\u102C\u103A \u1004\u103D\u1031\u1019\u101C\u103D\u103E\u1032\u101B\u101E\u1031\u1038\u1010\u1032\u1037 Order \u1010\u103D\u1031\u1000\u102D\u102F \u101B\u103E\u1004\u103A\u1038\u1011\u102F\u1010\u103A\u1015\u103C\u102E\u1038 Stock Lock \u1010\u103D\u1031 \u1015\u103C\u1014\u103A\u1016\u103D\u1004\u1037\u103A\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B` + (refundedSplits > 0 ? `
\u{1F4B8} Split Wallet Auto-Refunded: <b>${refundedSplits}</b>` : "") : "\u2705 \u1041\u1045 \u1019\u102D\u1014\u1005\u103A\u1000\u103B\u1031\u102C\u103A Expired Unpaid Order \u1019\u101B\u103E\u102D\u1015\u102B (Stock Lock \u1021\u102C\u1038\u101C\u102F\u1036\u1038 \u101B\u103E\u1004\u103A\u1038\u101C\u1004\u103A\u1038\u1014\u1031\u1015\u102B\u1010\u101A\u103A)\u104B";
    await sendMessage(env, admin.telegram_id, msgText, {
      inline_keyboard: [[{ text: "Back to Orders", callback_data: "adm:orders", style: "primary" }]]
    });
    return true;
  }
  if (data === "adm:ord:find") {
    await setUserState(env, admin.telegram_id, { action: "admin_find_order" });
    await sendMessage(
      env,
      admin.telegram_id,
      "\u101B\u103E\u102C\u1001\u103B\u1004\u103A\u1010\u1032\u1037 <b>6-Digit Ref / TxID</b>\u104A <b>Order ID</b> (<code>ORD-...</code>)\u104A <b>Top-Up ID</b> (<code>TOP-...</code>)\u104A <b>User ID</b> \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A <b>@username</b> \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:",
      { inline_keyboard: [[{ text: "Cancel", callback_data: "adm:orders", style: "danger" }]] }
    );
    return true;
  }
  if (data === "adm:key:confirm" || data === "adm:key:retry") {
    const rawS = admin.state ? JSON.parse(admin.state) : null;
    if (!rawS || rawS.action !== "admin_confirm_deliver_key") {
      await showAdminHome(env, admin.telegram_id, msgId);
      return true;
    }
    if (data === "adm:key:retry") {
      await setUserState(env, admin.telegram_id, {
        action: rawS.isWarranty ? "admin_warranty_replace" : "admin_deliver_key",
        orderId: rawS.orderId
      });
      await sendMessage(env, admin.telegram_id, "Account / Key \u1021\u1019\u103E\u1014\u103A\u1000\u102D\u102F \u1015\u103C\u1014\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:", {
        inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]]
      });
      return true;
    }
    await setUserState(env, admin.telegram_id, null);
    const ord = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(rawS.orderId).first();
    if (!ord) return true;
    if (rawS.isWarranty) {
      await deliverWarrantyReplacement(env, admin.telegram_id, ord, rawS.keyText);
    } else {
      await deliverOrderToCustomer(env, ord, rawS.keyText, admin.telegram_id);
    }
    return true;
  }
  if (data.startsWith("adm:ord:view:")) {
    const oid = Number(data.split(":")[3]);
    await showAdminOrderDetail(env, admin.telegram_id, oid, msgId);
    return true;
  }
  if (data.startsWith("adm:ord:refask:")) {
    const oid = Number(data.split(":")[3]);
    const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first();
    if (!o) return true;
    if (o.status === "refunded") {
      await sendMessage(env, admin.telegram_id, `${o.order_no} \u1000\u102D\u102F Refund \u1015\u1031\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1015\u102B\u104B`);
      return true;
    }
    await sendMessage(
      env,
      admin.telegram_id,
      `<b>\u{1F4B8} Direct Wallet Refund Confirm</b>
Order: <code>${escHtml(o.order_no)}</code>
Product: ${escHtml(o.product_name)}
Refund Amount: <b>${fmtMmk(o.total_amount)}</b>

Customer Wallet \u1011\u1032 \u1004\u103D\u1031\u1015\u103C\u1014\u103A\u1021\u1019\u103A\u1038\u1019\u103E\u102C \u101E\u1031\u1001\u103B\u102C\u1015\u102B\u101E\u101C\u102C\u1038?`,
      {
        inline_keyboard: [
          [
            { text: `\u2705 Confirm Refund ${fmtMmk(o.total_amount)}`, callback_data: `adm:ord:refdo:${o.id}`, style: "danger" }
          ],
          [{ text: "Cancel", callback_data: `adm:ord:view:${o.id}`, style: "primary" }]
        ]
      }
    );
    return true;
  }
  if (data.startsWith("adm:ord:refdo:")) {
    const oid = Number(data.split(":")[3]);
    const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first();
    if (!o) return true;
    if (o.status === "refunded") {
      await sendMessage(env, admin.telegram_id, `${o.order_no} \u1000\u102D\u102F Refund \u1015\u1031\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1015\u102B\u104B`);
      return true;
    }
    await Promise.all([
      env.DB.prepare("UPDATE bot_orders SET status = 'refunded', updated_at = ? WHERE id = ?").bind(nowSec(), o.id).run(),
      addBalance(env, o.telegram_id, o.total_amount),
      upsertWarrantyClaim(env, o.id, o.telegram_id, "refunded", "Direct Admin Refund")
    ]);
    await Promise.all([
      sendMessage(
        env,
        o.telegram_id,
        `<b>\u{1F4B8} Order Refunded to Wallet</b>
Order: <code>${escHtml(o.order_no)}</code>
Product: ${escHtml(o.product_name)}
Refunded: <b>+${fmtMmk(o.total_amount)}</b>`,
        { inline_keyboard: [[{ text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" }]] }
      ),
      sendMessage(
        env,
        admin.telegram_id,
        `\u2705 Refunded <b>${fmtMmk(o.total_amount)}</b> to <code>${o.telegram_id}</code> (<code>${escHtml(o.order_no)}</code>)`
      )
    ]);
    return true;
  }
  if (data.startsWith("adm:ord:slip:")) {
    const oid = Number(data.split(":")[3]);
    const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first();
    if (!o || !o.slip_file_id) {
      await sendMessage(env, admin.telegram_id, "\u1012\u102E Order \u1019\u103E\u102C \u1010\u1004\u103A\u1011\u102C\u1038\u1010\u1032\u1037 \u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1019\u101B\u103E\u102D\u1015\u102B\u104B");
      return true;
    }
    const uname = o.username ? `@${escHtml(o.username)}` : `ID ${o.telegram_id}`;
    const cap = `<b>\u{1F5BC}\uFE0F Payment Slip (${escHtml(o.order_no)})</b>
Customer: ${uname} (<code>${o.telegram_id}</code>)
Product: <b>${escHtml(o.product_name)}</b> x${o.quantity}
Amount: <b>${fmtMmk(o.total_amount)}</b> (${escHtml(o.payment_method.toUpperCase())})
Status: <b>${escHtml(o.status.toUpperCase())}</b>` + (o.txn_ref ? `
Ref: <code>${escHtml(o.txn_ref)}</code>` : "");
    await sendPhoto(env, admin.telegram_id, o.slip_file_id, cap, {
      inline_keyboard: [
        [{ text: `\u{1F4E6} Back to ${o.order_no}`, callback_data: `adm:ord:view:${o.id}`, style: "primary" }]
      ]
    });
    return true;
  }
  if (data.startsWith("adm:top:slip:")) {
    const tid = Number(data.split(":")[3]);
    const t = await env.DB.prepare("SELECT * FROM bot_topups WHERE id = ?").bind(tid).first();
    if (!t || !t.slip_file_id) {
      await sendMessage(env, admin.telegram_id, "\u1012\u102E Top-Up \u1019\u103E\u102C \u1010\u1004\u103A\u1011\u102C\u1038\u1010\u1032\u1037 \u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1019\u101B\u103E\u102D\u1015\u102B\u104B");
      return true;
    }
    const uname = t.username ? `@${escHtml(t.username)}` : `ID ${t.telegram_id}`;
    const cap = `<b>\u{1F5BC}\uFE0F Top-Up Slip (${escHtml(t.topup_no)})</b>
Customer: ${uname} (<code>${t.telegram_id}</code>)
Amount: <b>${fmtMmk(t.amount)}</b> (${escHtml(t.payment_method.toUpperCase())})
Status: <b>${escHtml(t.status.toUpperCase())}</b>` + (t.txn_ref ? `
Ref: <code>${escHtml(t.txn_ref)}</code>` : "");
    await sendPhoto(env, admin.telegram_id, t.slip_file_id, cap);
    return true;
  }
  if (data.startsWith("adm:ord:ping:")) {
    const oid = Number(data.split(":")[3]);
    const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first();
    if (!o) {
      await sendMessage(env, admin.telegram_id, "Order \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
      return true;
    }
    await setUserState(env, admin.telegram_id, { action: "admin_ping_order_buyer", orderId: oid });
    const uname = o.username ? `@${escHtml(o.username)}` : `ID ${o.telegram_id}`;
    const presetRows = ORDER_PING_PRESETS.map((p, idx) => [
      { text: p.label, callback_data: `adm:ord:pingq:${o.id}:${idx}`, style: "success" }
    ]);
    presetRows.push([{ text: "Cancel", callback_data: `adm:ord:view:${o.id}`, style: "danger" }]);
    await sendMessage(
      env,
      admin.telegram_id,
      `<b>\u{1F4E9} Direct Message to Buyer</b>
Order: <code>${escHtml(o.order_no)}</code>
Customer: ${uname} (<code>${o.telegram_id}</code>)
Product: <b>${escHtml(o.product_name)}</b>

\u1021\u1031\u102C\u1000\u103A\u1000 \u1021\u101E\u1004\u1037\u103A\u101E\u102F\u1036\u1038\u1001\u101C\u102F\u1010\u103A \u1041 \u1001\u103B\u1000\u103A\u1014\u103E\u102D\u1015\u103A\u1015\u102D\u102F\u1037\u1014\u102D\u102F\u1004\u103A\u101E\u101C\u102D\u102F \u1005\u102C\u101E\u102C\u1038 (\u101E\u102D\u102F\u1037) \u1015\u102F\u1036 \u1000\u102D\u102F\u101A\u103A\u1010\u102D\u102F\u1004\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u101C\u102D\u102F\u1037\u101C\u100A\u103A\u1038 \u101B\u1015\u102B\u1010\u101A\u103A:`,
      { inline_keyboard: presetRows }
    );
    return true;
  }
  if (data.startsWith("adm:ord:pingq:")) {
    const parts = data.split(":");
    const oid = Number(parts[3]);
    const idx = Number(parts[4]);
    const preset = ORDER_PING_PRESETS[idx];
    await setUserState(env, admin.telegram_id, null);
    const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first();
    if (!o || !preset) return true;
    await sendOrderBuyerPing(env, admin.telegram_id, o, preset.text);
    return true;
  }
  if (data.startsWith("adm:ord:note:")) {
    const oid = Number(data.split(":")[3]);
    await setUserState(env, admin.telegram_id, { action: "admin_set_order_note", orderId: oid });
    await sendMessage(
      env,
      admin.telegram_id,
      "<b>\u{1F4DD} Private Admin Order Note</b>\nCustomer \u1019\u1019\u103C\u1004\u103A\u101B\u1018\u1032 Admin \u101E\u102E\u1038\u101E\u1014\u1037\u103A \u1019\u103E\u1010\u103A\u1011\u102C\u1038\u1019\u100A\u1037\u103A \u1005\u102C\u101E\u102C\u1038\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1016\u103B\u1000\u103A\u101B\u1014\u103A <code>OFF</code>):",
      { inline_keyboard: [[{ text: "Cancel", callback_data: `adm:ord:view:${oid}`, style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("adm:ord:resend:")) {
    const oid = Number(data.split(":")[3]);
    const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first();
    if (!o || !o.delivered_key) {
      await sendMessage(env, admin.telegram_id, "\u1012\u102E Order \u1019\u103E\u102C \u1015\u102D\u102F\u1037\u1011\u102C\u1038\u1010\u1032\u1037 Key \u1019\u101B\u103E\u102D\u1015\u102B\u104B");
      return true;
    }
    const protectResend = settings.protect_delivery !== "0";
    await Promise.all([
      sendMessage(
        env,
        o.telegram_id,
        `<b>\u{1F4E4} Order Key Re-Sent</b>
Order: <code>${escHtml(o.order_no)}</code>
Product: ${escHtml(o.product_name)} x${o.quantity}

<b>Account / Key (Tap to Reveal \u{1F512}):</b>
${formatProtectedKeyHtml(o.delivered_key)}`,
        {
          inline_keyboard: [
            ...buildCredentialCopyRows(o.delivered_key, o.order_no),
            [{ text: "My Orders", callback_data: "orders:list:0", style: "primary" }]
          ]
        },
        protectResend ? { protect_content: true } : void 0
      ),
      sendMessage(
        env,
        admin.telegram_id,
        `\u2705 <code>${escHtml(o.order_no)}</code> \u104F Key \u1000\u102D\u102F Customer (<code>${o.telegram_id}</code>) \u1006\u102E \u1015\u103C\u1014\u103A\u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B`
      )
    ]);
    return true;
  }
  if (data.startsWith("adm:ord:ok:")) {
    const oid = Number(data.split(":")[3]);
    const order = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first();
    if (!order) return true;
    if (order.status === "delivered") {
      await sendMessage(env, admin.telegram_id, `${order.order_no} Deliver \u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1015\u102B\u104B`);
      return true;
    }
    const keys = await popStockKeys(env, order.product_id, order.quantity, order.id);
    if (keys && keys.length >= order.quantity) {
      await deliverOrderToCustomer(env, order, keys.join("\n"), admin.telegram_id);
      return true;
    }
    const wasAlreadyApproved = order.status === "approved";
    const [, , targetEmail] = await Promise.all([
      env.DB.prepare("UPDATE bot_orders SET status = 'approved', updated_at = ? WHERE id = ?").bind(nowSec(), order.id).run(),
      setUserState(env, admin.telegram_id, { action: "admin_deliver_key", orderId: order.id }),
      getOrderTargetEmail(env, order.id),
      !wasAlreadyApproved ? sendMessage(
        env,
        order.telegram_id,
        `\u2705 <b>\u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1021\u1010\u100A\u103A\u1015\u103C\u102F\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E (${escHtml(order.order_no)})</b>
Product: <b>${escHtml(order.product_name)}</b> x${order.quantity}

\u23F3 Admin \u1019\u103E Account / Key \u1015\u103C\u1004\u103A\u1006\u1004\u103A\u1015\u1031\u1038\u1014\u1031\u1015\u102B\u1015\u103C\u102E \u2014 \u1019\u1000\u103C\u102C\u1019\u102E \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A \u1001\u100F\u1005\u1031\u102C\u1004\u1037\u103A\u1015\u1031\u1038\u1015\u102B\u1014\u1031\u102C\u103A\u104B`,
        {
          inline_keyboard: [
            [{ text: "\u{1F4E6} View Order", callback_data: `orders:view:${order.id}`, style: "primary" }]
          ]
        }
      ).catch(() => {
      }) : Promise.resolve()
    ]);
    const okKbRows = [];
    if (targetEmail) {
      const emBtn = copyBtn("\u{1F4CB} Copy Email", targetEmail, "primary");
      if (emBtn) okKbRows.push([emBtn]);
    }
    okKbRows.push([{ text: "Cancel", callback_data: "adm:home", style: "danger" }]);
    await sendMessage(
      env,
      admin.telegram_id,
      `<b>${escHtml(order.order_no)}</b> \xB7 ${escHtml(order.product_name)} x${order.quantity}` + (targetEmail ? `
\u{1F4E7} Target Email: <code>${escHtml(targetEmail)}</code>` : "") + `

Account / Key \u1000\u102D\u102F Paste \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`,
      { inline_keyboard: okKbRows }
    );
    return true;
  }
  if (data.startsWith("adm:ord:no:")) {
    const oid = Number(data.split(":")[3]);
    await sendMessage(env, admin.telegram_id, "<b>Reject Reason \u101B\u103D\u1031\u1038\u1015\u102B (\u101E\u102D\u102F\u1037) \u1000\u102D\u102F\u101A\u103A\u1010\u102D\u102F\u1004\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102B:</b>", {
      inline_keyboard: [
        [{ text: "\u274C Slip \u1019\u1019\u103E\u1014\u103A / \u1019\u101B\u103E\u1004\u103A\u1038", callback_data: `adm:ord:rej:${oid}:slip`, style: "danger" }],
        [{ text: "\u274C \u1015\u1019\u102C\u100F\u1019\u1000\u102D\u102F\u1000\u103A", callback_data: `adm:ord:rej:${oid}:amt`, style: "danger" }],
        [{ text: "\u274C \u1015\u103C\u1031\u1005\u102C\u1011\u1015\u103A\u1014\u1031 / \u1021\u1010\u102F", callback_data: `adm:ord:rej:${oid}:dup`, style: "danger" }],
        [
          { text: "\u270F\uFE0F Custom Reason", callback_data: `adm:ord:rej:${oid}:custom`, style: "primary" },
          { text: "Cancel", callback_data: "adm:home", style: "primary" }
        ]
      ]
    });
    return true;
  }
  if (data.startsWith("adm:ord:rej:")) {
    const parts = data.split(":");
    const oid = Number(parts[3]);
    const code = parts[4] || "custom";
    if (code === "custom") {
      await setUserState(env, admin.telegram_id, { action: "admin_reject_order", orderId: oid });
      await sendMessage(env, admin.telegram_id, "Reject Reason \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:", {
        inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]]
      });
      return true;
    }
    await executeOrderReject(env, admin.telegram_id, oid, ORDER_REJECT_PRESETS[code] || "Rejected by Admin");
    return true;
  }
  if (data.startsWith("adm:top:ok:")) {
    const tid = Number(data.split(":")[3]);
    const top = await env.DB.prepare(
      "SELECT * FROM bot_topups WHERE id = ? AND status = 'pending_review'"
    ).bind(tid).first();
    if (!top) {
      await sendMessage(env, admin.telegram_id, "\u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038 Top-Up \u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B");
      return true;
    }
    await Promise.all([
      env.DB.prepare("UPDATE bot_topups SET status = 'approved', updated_at = ? WHERE id = ?").bind(nowSec(), top.id).run(),
      addBalance(env, top.telegram_id, top.amount)
    ]);
    await Promise.all([
      sendMessage(
        env,
        top.telegram_id,
        `<b>Top-Up Approved</b>
ID: <code>${top.topup_no}</code>
Added: <b>+${fmtMmk(top.amount)}</b>`,
        { inline_keyboard: [[{ text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" }]] },
        { message_effect_id: EFFECT_CELEBRATION }
      ),
      sendMessage(env, admin.telegram_id, `Approved: ${top.topup_no} (+${fmtMmk(top.amount)})`)
    ]);
    return true;
  }
  if (data.startsWith("adm:top:no:")) {
    const tid = Number(data.split(":")[3]);
    await sendMessage(
      env,
      admin.telegram_id,
      "<b>Top-Up Reject Reason \u101B\u103D\u1031\u1038\u1015\u102B:</b>",
      {
        inline_keyboard: [
          [{ text: "\u274C Slip \u1019\u1019\u103E\u1014\u103A / \u1019\u101B\u103E\u1004\u103A\u1038", callback_data: `adm:top:rej:${tid}:slip`, style: "danger" }],
          [{ text: "\u274C \u1015\u1019\u102C\u100F\u1019\u1000\u102D\u102F\u1000\u103A", callback_data: `adm:top:rej:${tid}:amt`, style: "danger" }],
          [{ text: "\u274C \u1015\u103C\u1031\u1005\u102C\u1011\u1015\u103A\u1014\u1031 / \u1021\u1010\u102F", callback_data: `adm:top:rej:${tid}:dup`, style: "danger" }],
          [
            { text: "\u270F\uFE0F Custom Reason", callback_data: `adm:top:rej:${tid}:custom`, style: "primary" },
            { text: "Cancel", callback_data: "adm:topups", style: "primary" }
          ]
        ]
      }
    );
    return true;
  }
  if (data.startsWith("adm:top:rej:")) {
    const parts = data.split(":");
    const tid = Number(parts[3]);
    const code = parts[4] || "custom";
    if (code === "custom") {
      await setUserState(env, admin.telegram_id, { action: "admin_reject_topup", topupId: tid });
      await sendMessage(env, admin.telegram_id, "Top-Up Reject Reason \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:");
      return true;
    }
    const reasonMap = {
      slip: "Slip \u1019\u1019\u103E\u1014\u103A / \u1019\u101B\u103E\u1004\u103A\u1038\u101C\u1004\u103A\u1038\u1015\u102B",
      amt: "\u1004\u103D\u1031\u1015\u1019\u102C\u100F \u1019\u1000\u102D\u102F\u1000\u103A\u100A\u102E\u1015\u102B",
      dup: "\u1015\u103C\u1031\u1005\u102C\u1011\u1015\u103A\u1014\u1031 / \u1021\u101E\u102F\u1036\u1038\u1015\u103C\u102F\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1016\u103C\u1005\u103A\u1015\u102B\u101E\u100A\u103A"
    };
    await executeTopupReject(env, admin.telegram_id, tid, reasonMap[code] || "Rejected");
    return true;
  }
  if (data === "adm:stats") {
    const now = nowSec();
    const mmtMs = Date.now() + 6.5 * 3600 * 1e3;
    const mmtDate = new Date(mmtMs);
    const mmtMidnightUtcSec = Math.floor(
      (Date.UTC(mmtDate.getUTCFullYear(), mmtDate.getUTCMonth(), mmtDate.getUTCDate()) - 6.5 * 3600 * 1e3) / 1e3
    );
    await ensureWarrantyClaimsTable(env);
    const [today, month, users, prods, todayOrders, todayTopups, wtySummary, refund30d] = await Promise.all([
      env.DB.prepare(
        "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount),0) AS rev, COALESCE(SUM(total_amount - cost_total),0) AS prof FROM bot_orders WHERE status = 'delivered' AND created_at >= ?"
      ).bind(now - 86400).first(),
      env.DB.prepare(
        "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount),0) AS rev, COALESCE(SUM(total_amount - cost_total),0) AS prof FROM bot_orders WHERE status = 'delivered' AND created_at >= ?"
      ).bind(now - 30 * 86400).first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_users").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_products WHERE active = 1").first(),
      env.DB.prepare(
        "SELECT payment_method, total_amount FROM bot_orders WHERE status = 'delivered' AND created_at >= ?"
      ).bind(mmtMidnightUtcSec).all(),
      env.DB.prepare(
        "SELECT payment_method, COALESCE(SUM(amount),0) AS amt FROM bot_topups WHERE status = 'approved' AND created_at >= ? GROUP BY payment_method"
      ).bind(mmtMidnightUtcSec).all(),
      env.DB.prepare(
        "SELECT status, COUNT(*) AS cnt FROM bot_warranty_claims WHERE updated_at >= ? GROUP BY status"
      ).bind(now - 30 * 86400).all(),
      env.DB.prepare(
        "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount),0) AS amt FROM bot_orders WHERE status = 'refunded' AND updated_at >= ?"
      ).bind(now - 30 * 86400).first()
    ]);
    const wtyMap = {};
    for (const w of wtySummary.results) wtyMap[w.status] = w.cnt;
    let kpayCash = 0;
    let mmqrCash = 0;
    let walletUsed = 0;
    for (const o of todayOrders.results) {
      const sp = parseSplitMethod(o.payment_method);
      if (sp.isSplit) {
        walletUsed += sp.walletUsed;
        const rem = Math.max(0, o.total_amount - sp.walletUsed);
        if (sp.baseMethod === "mmqr") mmqrCash += rem;
        else kpayCash += rem;
      } else if (sp.baseMethod === "wallet") {
        walletUsed += o.total_amount;
      } else if (sp.baseMethod === "mmqr") {
        mmqrCash += o.total_amount;
      } else {
        kpayCash += o.total_amount;
      }
    }
    for (const t of todayTopups.results) {
      if ((t.payment_method || "").toLowerCase().includes("mmqr")) mmqrCash += t.amt;
      else kpayCash += t.amt;
    }
    const text = `<b>Store Stats</b>
Users: <b>${users?.cnt ?? 0}</b> \xB7 Products: <b>${prods?.cnt ?? 0}</b>

<b>24H:</b> ${today?.cnt ?? 0} orders \xB7 ${fmtMmk(today?.rev ?? 0)}
Profit: <b>${fmtMmk(today?.prof ?? 0)}</b>

<b>\u{1F9FE} Today Cash-Flow (MMT):</b>
\u2022 KBZPay \u101D\u1004\u103A\u1004\u103D\u1031: <b>${fmtMmk(kpayCash)}</b>
\u2022 MMQR \u101D\u1004\u103A\u1004\u103D\u1031: <b>${fmtMmk(mmqrCash)}</b>
\u2022 Wallet \u101E\u102F\u1036\u1038\u1004\u103D\u1031: <b>${fmtMmk(walletUsed)}</b>

<b>30D:</b> ${month?.cnt ?? 0} orders \xB7 ${fmtMmk(month?.rev ?? 0)}
Profit: <b>${fmtMmk(month?.prof ?? 0)}</b>

<b>\u{1F6E0} Warranty & Refunds (30D):</b>
\u2022 Replaced: <b>${wtyMap.replaced || 0}</b> \xB7 Refunded: <b>${refund30d?.cnt ?? 0}</b> (${fmtMmk(refund30d?.amt ?? 0)})
\u2022 Reviewing: <b>${wtyMap.reviewing || 0}</b> \xB7 Rejected: <b>${wtyMap.rejected || 0}</b>`;
    const ymd = `${mmtDate.getUTCFullYear()}-${String(mmtDate.getUTCMonth() + 1).padStart(2, "0")}-${String(mmtDate.getUTCDate()).padStart(2, "0")}`;
    const dailyCopyText = `TM-Tech Daily (${ymd} MMT)
24H: ${today?.cnt ?? 0} ord | Sales: ${fmtMmk(today?.rev ?? 0)} | Profit: ${fmtMmk(today?.prof ?? 0)}
Cash: KPay ${fmtMmk(kpayCash)} | MMQR ${fmtMmk(mmqrCash)} | Wallet ${fmtMmk(walletUsed)}
30D: ${month?.cnt ?? 0} ord | Profit: ${fmtMmk(month?.prof ?? 0)} | Refunds: ${refund30d?.cnt ?? 0} (${fmtMmk(refund30d?.amt ?? 0)})`;
    const copyDailyBtn = copyBtn("\u{1F4CB} Copy Daily Report", dailyCopyText.slice(0, 255), "success");
    const statsKb = [];
    if (copyDailyBtn) statsKb.push([copyDailyBtn]);
    statsKb.push([{ text: "Back", callback_data: "adm:home", style: "primary" }]);
    await editMessageText(env, admin.telegram_id, msgId, text, {
      inline_keyboard: statsKb
    });
    return true;
  }
  if (data.startsWith("adm:prods:")) {
    await recategorizeAllProducts(env);
    invalidateProductsCache();
    const rows = await env.DB.prepare(
      "SELECT category, COUNT(*) AS total, SUM(CASE WHEN active = 1 AND stock > 0 THEN 1 ELSE 0 END) AS shown FROM bot_products GROUP BY category ORDER BY category ASC"
    ).all();
    const buttons = [];
    for (let i = 0; i < rows.results.length; i += 2) {
      const pair = rows.results.slice(i, i + 2).map((c) => ({
        text: `${c.shown > 0 ? "\u2705" : "\u274C"} ${c.category} (${c.shown}/${c.total})`,
        callback_data: `adm:pcat:${encodeURIComponent(c.category)}:0`,
        style: c.shown > 0 ? "success" : "danger"
      }));
      buttons.push(pair);
    }
    buttons.push([
      { text: "\u2705 Show All", callback_data: "adm:catall:on", style: "success" },
      { text: "\u274C Hide All", callback_data: "adm:catall:off", style: "danger" }
    ]);
    buttons.push([
      { text: "+ Add Product", callback_data: "adm:prod:add", style: "primary" },
      { text: "Back", callback_data: "adm:home", style: "primary" }
    ]);
    const totalShown = rows.results.reduce((s, r) => s + Number(r.shown || 0), 0);
    const totalAll = rows.results.reduce((s, r) => s + Number(r.total || 0), 0);
    await editMessageText(
      env,
      admin.telegram_id,
      msgId,
      `<b>Product Picker (${totalShown}/${totalAll} Shown)</b>

Category \u101B\u103D\u1031\u1038\u1015\u103C\u102E\u1038 \u1019\u101B\u1031\u102C\u1004\u103A\u1038\u1001\u103B\u1004\u103A\u1010\u1032\u1037 Product \u1010\u103D\u1031\u1000\u102D\u102F \u1041 \u1001\u103B\u1000\u103A\u1014\u103E\u102D\u1015\u103A\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A\u104B`,
      { inline_keyboard: buttons }
    );
    return true;
  }
  if (data === "adm:catall:on" || data === "adm:catall:off") {
    const turnOn = data === "adm:catall:on";
    if (turnOn) {
      await env.DB.prepare("UPDATE bot_products SET active = CASE WHEN stock > 0 THEN 1 ELSE 0 END, updated_at = ?").bind(nowSec()).run();
    } else {
      await env.DB.prepare("UPDATE bot_products SET active = -1, updated_at = ?").bind(nowSec()).run();
    }
    invalidateProductsCache();
    const rows = await env.DB.prepare(
      "SELECT category, COUNT(*) AS total, SUM(CASE WHEN active = 1 AND stock > 0 THEN 1 ELSE 0 END) AS shown FROM bot_products GROUP BY category ORDER BY category ASC"
    ).all();
    const buttons = [];
    for (let i = 0; i < rows.results.length; i += 2) {
      const pair = rows.results.slice(i, i + 2).map((c) => ({
        text: `${c.shown > 0 ? "\u2705" : "\u274C"} ${c.category} (${c.shown}/${c.total})`,
        callback_data: `adm:pcat:${encodeURIComponent(c.category)}:0`,
        style: c.shown > 0 ? "success" : "danger"
      }));
      buttons.push(pair);
    }
    buttons.push([
      { text: "\u2705 Show All", callback_data: "adm:catall:on", style: "success" },
      { text: "\u274C Hide All", callback_data: "adm:catall:off", style: "danger" }
    ]);
    buttons.push([
      { text: "+ Add Product", callback_data: "adm:prod:add", style: "primary" },
      { text: "Back", callback_data: "adm:home", style: "primary" }
    ]);
    const totalShown = rows.results.reduce((s, r) => s + Number(r.shown || 0), 0);
    const totalAll = rows.results.reduce((s, r) => s + Number(r.total || 0), 0);
    await editMessageText(
      env,
      admin.telegram_id,
      msgId,
      `<b>Product Picker (${totalShown}/${totalAll} Shown)</b>

${turnOn ? "All products enabled." : "All products hidden \u2014 tap any category to pick what to sell."}`,
      { inline_keyboard: buttons }
    );
    return true;
  }
  if (data.startsWith("adm:pcat:") || data.startsWith("adm:ptog:") || data.startsWith("adm:cset:")) {
    let category = "";
    let page = 0;
    if (data.startsWith("adm:pcat:")) {
      const parts = data.split(":");
      category = decodeURIComponent(parts[2] || "");
      page = Number(parts[3] || 0);
    } else if (data.startsWith("adm:ptog:")) {
      const parts = data.split(":");
      const pid = Number(parts[2]);
      category = decodeURIComponent(parts[3] || "");
      page = Number(parts[4] || 0);
      const cur = await env.DB.prepare("SELECT active, stock FROM bot_products WHERE id = ?").bind(pid).first();
      if (cur) {
        const nextActive = cur.active === 1 ? -1 : cur.stock > 0 ? 1 : 0;
        await env.DB.prepare("UPDATE bot_products SET active = ?, updated_at = ? WHERE id = ?").bind(nextActive, nowSec(), pid).run();
        invalidateProductsCache();
      }
    } else if (data.startsWith("adm:cset:")) {
      const parts = data.split(":");
      const mode = parts[2];
      category = decodeURIComponent(parts[3] || "");
      page = 0;
      if (mode === "on") {
        await env.DB.prepare(
          "UPDATE bot_products SET active = CASE WHEN stock > 0 THEN 1 ELSE 0 END, updated_at = ? WHERE category = ?"
        ).bind(nowSec(), category).run();
      } else {
        await env.DB.prepare("UPDATE bot_products SET active = -1, updated_at = ? WHERE category = ?").bind(nowSec(), category).run();
      }
      invalidateProductsCache();
    }
    const perPage = 8;
    const allInCat = await env.DB.prepare(
      `SELECT p.*, s.name AS source_name
       FROM bot_products p
       LEFT JOIN bot_sources s ON p.source_id = s.id
       WHERE p.category = ?
       ORDER BY p.price ASC, p.cost_mmk ASC, p.id ASC`
    ).bind(category).all();
    const total = allInCat.results.length;
    const shownCnt = allInCat.results.filter((p) => p.active === 1 && p.stock > 0).length;
    const offset = Math.max(0, page) * perPage;
    const items = allInCat.results.slice(offset, offset + perPage);
    const hasNext = total > offset + perPage;
    const shortSup = (s) => {
      if (!s) return "Manual";
      const first = s.trim().split(/\s+/)[0] || s.trim();
      return first.slice(0, 8);
    };
    const encCat = encodeURIComponent(category);
    const compareLines = [];
    const buttons = items.map((p, idx) => {
      const isShown = p.active === 1 && p.stock > 0;
      const tag = p.active === -1 ? "\u274C" : p.stock <= 0 ? "\u23F3" : "\u2705";
      const supTag = shortSup(p.source_name);
      const wtyText = p.warranty ? ` \xB7 ${p.warranty}` : "";
      compareLines.push(
        `${offset + idx + 1}. ${tag} <b>[${escHtml(supTag)}]</b> ${escHtml(p.name.slice(0, 42))}
   Cost ${Math.round(p.cost_mmk).toLocaleString("en-US")} \u2192 <b>${Math.round(p.price).toLocaleString("en-US")} Ks</b> (Stock: ${p.stock}${escHtml(wtyText)})`
      );
      return [
        {
          text: `${tag} [${supTag}] ${p.name.slice(0, 18)} \xB7 ${Math.round(p.price).toLocaleString("en-US")} Ks`,
          callback_data: `adm:ptog:${p.id}:${encCat}:${page}`,
          style: isShown ? "success" : "danger"
        }
      ];
    });
    const nav = [];
    if (page > 0) nav.push({ text: "Prev", callback_data: `adm:pcat:${encCat}:${page - 1}` });
    if (hasNext) nav.push({ text: "Next", callback_data: `adm:pcat:${encCat}:${page + 1}` });
    if (nav.length) buttons.push(nav);
    buttons.push([
      { text: "\u2705 Show Category", callback_data: `adm:cset:on:${encCat}`, style: "success" },
      { text: "\u274C Hide Category", callback_data: `adm:cset:off:${encCat}`, style: "danger" }
    ]);
    buttons.push([
      { text: "All Categories", callback_data: "adm:prods:0", style: "primary" },
      { text: "Admin Panel", callback_data: "adm:home", style: "primary" }
    ]);
    const headerText = `<b>${escHtml(category)}</b> (${shownCnt}/${total} Shown \xB7 Page ${page + 1})
<i>\u1008\u1031\u1038\u1021\u1014\u100A\u103A\u1038\u1006\u102F\u1036\u1038\u1019\u103E \u1021\u1019\u103B\u102C\u1038\u1006\u102F\u1036\u1038 \u1005\u102E\u1011\u102C\u1038\u101E\u100A\u103A (\u2705 \u1006\u102D\u102F\u1004\u103A\u101B\u103E\u1031\u1037\u1015\u103C \xB7 \u274C \u1002\u102D\u102F\u1012\u1031\u102B\u1004\u103A)</i>

` + compareLines.join("\n");
    await editMessageText(
      env,
      admin.telegram_id,
      msgId,
      headerText.slice(0, 4e3),
      { inline_keyboard: buttons }
    );
    return true;
  }
  if (data.startsWith("adm:prod:view:")) {
    const pid = Number(data.split(":")[3]);
    const [p, unusedKeys] = await Promise.all([
      env.DB.prepare("SELECT * FROM bot_products WHERE id = ?").bind(pid).first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_stock_keys WHERE product_id = ? AND used = 0").bind(pid).first()
    ]);
    if (!p) return true;
    const text = `<b>#${p.id} ${escHtml(p.name)}</b>
Brand: ${escHtml(p.category)} \xB7 ${p.active ? "Active" : "Hidden"}
Sell: <b>${fmtMmk(p.price)}</b> \xB7 Cost: ${fmtMmk(p.cost_mmk)}
Stock: <b>${p.stock}</b> (Keys: ${unusedKeys?.cnt ?? 0})
Warranty: ${escHtml(p.warranty)}`;
    await editMessageText(env, admin.telegram_id, msgId, text, {
      inline_keyboard: [
        [{ text: "Add Stock Keys", callback_data: `adm:prod:keys:${p.id}`, style: "success" }],
        [
          { text: p.active ? "Hide" : "Enable", callback_data: `adm:prod:tog:${p.id}` },
          { text: "Delete", callback_data: `adm:prod:del:${p.id}`, style: "danger" }
        ],
        [{ text: "Back", callback_data: "adm:prods:0", style: "primary" }]
      ]
    });
    return true;
  }
  if (data.startsWith("adm:prod:tog:")) {
    const pid = Number(data.split(":")[3]);
    await env.DB.prepare(
      "UPDATE bot_products SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END, updated_at = ? WHERE id = ?"
    ).bind(nowSec(), pid).run();
    invalidateProductsCache();
    await showAdminHome(env, admin.telegram_id, msgId);
    return true;
  }
  if (data.startsWith("adm:prod:del:")) {
    const pid = Number(data.split(":")[3]);
    await env.DB.prepare("DELETE FROM bot_products WHERE id = ?").bind(pid).run();
    invalidateProductsCache();
    await showAdminHome(env, admin.telegram_id, msgId);
    return true;
  }
  if (data.startsWith("adm:prod:keys:")) {
    const pid = Number(data.split(":")[3]);
    await setUserState(env, admin.telegram_id, { action: "admin_add_keys", productId: pid });
    await sendMessage(env, admin.telegram_id, "Key \u1010\u103D\u1031\u1000\u102D\u102F \u1041 \u1000\u103C\u1031\u102C\u1004\u103A\u1038 \u1041 \u1001\u102F Paste \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:", {
      inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]]
    });
    return true;
  }
  if (data === "adm:prod:add") {
    await setUserState(env, admin.telegram_id, { action: "admin_add_product", step: 1, draft: {} });
    await sendMessage(
      env,
      admin.telegram_id,
      "<b>Add Product (1/6)</b>\nBrand / Category \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1025\u1015\u1019\u102C: <code>ChatGPT</code>):",
      { inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]] }
    );
    return true;
  }
  if (data === "adm:sources") {
    const rows = await env.DB.prepare("SELECT * FROM bot_sources ORDER BY id DESC").all();
    const buttons = rows.results.map((s) => [
      { text: `Sync: ${s.name}`, callback_data: `adm:src:sync:${s.id}` },
      { text: "Delete", callback_data: `adm:src:del:${s.id}`, style: "danger" }
    ]);
    buttons.push([{ text: "+ Connect Supplier API", callback_data: "adm:src:add", style: "success" }]);
    buttons.push([{ text: "Back", callback_data: "adm:home", style: "primary" }]);
    await editMessageText(
      env,
      admin.telegram_id,
      msgId,
      `<b>Supplier APIs (${rows.results.length})</b>

ProdSeller (<code>psk_...</code>), Canboso (<code>tgb_...</code>), \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A Custom API URL \u1001\u103B\u102D\u1010\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B`,
      { inline_keyboard: buttons }
    );
    return true;
  }
  if (data === "adm:src:add") {
    await setUserState(env, admin.telegram_id, { action: "admin_add_source" });
    await sendMessage(
      env,
      admin.telegram_id,
      `<b>Connect Any Supplier API</b>

\u1018\u101A\u103A Supplier Bot \u1000 API \u1005\u102C\u1019\u1006\u102D\u102F \u1012\u102E\u1000\u102D\u102F <b>Forward</b> \u101C\u102F\u1015\u103A\u1015\u102D\u102F\u1037\u101C\u102D\u102F\u1000\u103A\u101B\u102F\u1036\u1015\u102B\u1015\u1032\u104B
<i>(ProdSeller, Canboso, Swagger/Docs link \u1015\u102B\u1010\u1032\u1037 API, Custom REST/SMM API \u1021\u1000\u102F\u1014\u103A \u1021\u1031\u102C\u103A\u1010\u102D\u102F\u1016\u1019\u103A\u1038\u1015\u103C\u102E\u1038 Sync \u1015\u1031\u1038\u1015\u102B\u1010\u101A\u103A)</i>`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "adm:sources", style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("adm:src:sync:")) {
    const sid = Number(data.split(":")[3]);
    const src = await env.DB.prepare("SELECT * FROM bot_sources WHERE id = ?").bind(sid).first();
    if (!src) return true;
    void sendChatAction(env, admin.telegram_id, "typing");
    await sendMessage(env, admin.telegram_id, `Syncing <b>${escHtml(src.name)}</b>...`);
    const res = await syncSupplierSource(env, src);
    invalidateProductsCache();
    const summary = res.ok ? `<b>Synced: ${escHtml(src.name)}</b>
Total: ${res.total} \xB7 New: ${res.created} \xB7 Updated: ${res.updated} \xB7 Saved (Unchanged): ${res.skipped}` + (res.created > 0 ? `

<i>Product \u1021\u101E\u1005\u103A\u1019\u103B\u102C\u1038\u1000\u102D\u102F \u1002\u102D\u102F\u1012\u1031\u102B\u1004\u103A (Hidden) \u1011\u1032 \u1011\u100A\u1037\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A \u2014 /admin \u2192 Products \u1019\u103E \u1008\u1031\u1038\u101A\u103E\u1009\u103A\u1015\u103C\u102E\u1038 \u2705 \u101B\u103D\u1031\u1038\u1016\u103D\u1004\u1037\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B</i>` : "") : `<b>Sync Failed (${escHtml(src.name)})</b>
<code>${escHtml(res.error)}</code>`;
    await sendMessage(env, admin.telegram_id, summary, {
      inline_keyboard: [[{ text: "Back", callback_data: "adm:sources", style: "primary" }]]
    });
    return true;
  }
  if (data.startsWith("adm:src:del:")) {
    const sid = Number(data.split(":")[3]);
    await env.DB.prepare("DELETE FROM bot_sources WHERE id = ?").bind(sid).run();
    invalidateProductsCache();
    await showAdminHome(env, admin.telegram_id, msgId);
    return true;
  }
  if (data === "adm:fx") {
    const fx = Number(settings.fx_rate || 5400);
    const prof = Number(settings.profit_mmk || 1e4);
    await setUserState(env, admin.telegram_id, { action: "admin_set_fx" });
    await sendMessage(
      env,
      admin.telegram_id,
      `<b>USDT Exchange Rate & Profit</b>
Current: 1 USDT = <b>${fx.toLocaleString("en-US")} MMK</b> \xB7 Profit: <b>${prof.toLocaleString("en-US")} MMK</b>
Example: $1 = <b>${fmtMmk(calcMmkPrice(1, fx, prof))}</b>

\u2022 Rate + Profit \u1042 \u1001\u102F\u101C\u102F\u1036\u1038\u1015\u103C\u1031\u102C\u1004\u103A\u1038\u101B\u1014\u103A: <code>5400 10000</code>
\u2022 USDT Rate \u1015\u1032\u1015\u103C\u1031\u102C\u1004\u103A\u1038\u101B\u1014\u103A: <code>5400</code>`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]] }
    );
    return true;
  }
  if (data === "adm:pay" || data === "adm:tog:kpay" || data === "adm:tog:mmqr") {
    let curSettings = settings;
    const curOnline = curSettings.admin_online !== "0";
    const curKpay = curSettings.kpay_enabled !== void 0 ? curSettings.kpay_enabled !== "0" : curOnline;
    const curMmqr = curSettings.mmqr_enabled !== void 0 ? curSettings.mmqr_enabled !== "0" : !curOnline;
    if (data === "adm:tog:kpay") {
      const next = curKpay ? "0" : "1";
      await setSetting(env, "kpay_enabled", next);
      curSettings = { ...curSettings, kpay_enabled: next };
    } else if (data === "adm:tog:mmqr") {
      const next = curMmqr ? "0" : "1";
      await setSetting(env, "mmqr_enabled", next);
      curSettings = { ...curSettings, mmqr_enabled: next };
    }
    const kpayOn = curSettings.kpay_enabled !== void 0 ? curSettings.kpay_enabled !== "0" : curOnline;
    const mmqrOn = curSettings.mmqr_enabled !== void 0 ? curSettings.mmqr_enabled !== "0" : !curOnline;
    const text = `<b>Payment Settings</b>

<b>KBZPay:</b> ${kpayOn ? "\u{1F7E2} ON" : "\u{1F534} OFF"}
Name: ${escHtml(curSettings.kpay_name || "-")} \xB7 <code>${escHtml(curSettings.kpay_phone || "-")}</code>
KPay QR: ${curSettings.kpay_qr_file_id ? "Set" : "Not set"}

<b>MMQR:</b> ${mmqrOn ? "\u{1F7E2} ON" : "\u{1F534} OFF"}
Name: ${escHtml(curSettings.mmqr_name || "-")}
MMQR Image: ${curSettings.mmqr_file_id ? "Set" : "Not set"}
Auto MMQR (MyanMyanPay): ${isMmPayConfigured(env) ? isMmPaySandbox(env) ? "\u{1F7E1} Connected (Sandbox)" : "\u{1F7E2} Connected (Live)" : "\u26AA Manual (Add Secrets)"}` + (isMmPayConfigured(env) ? `
Webhook: <code>${escHtml(getMmPayCallbackUrl())}</code>` : "");
    await editMessageText(env, admin.telegram_id, msgId, text, {
      inline_keyboard: [
        [
          {
            text: kpayOn ? "\u{1F7E2} KPay: ON" : "\u{1F534} KPay: OFF",
            callback_data: "adm:tog:kpay",
            style: kpayOn ? "success" : "danger"
          },
          {
            text: mmqrOn ? "\u{1F7E2} MMQR: ON" : "\u{1F534} MMQR: OFF",
            callback_data: "adm:tog:mmqr",
            style: mmqrOn ? "success" : "danger"
          }
        ],
        [
          { text: "KPay Name", callback_data: "adm:set:kpay_name" },
          { text: "KPay Phone", callback_data: "adm:set:kpay_phone" }
        ],
        [{ text: "Upload KPay QR", callback_data: "adm:setp:kpay_qr_file_id" }],
        [
          { text: "MMQR Name", callback_data: "adm:set:mmqr_name" },
          { text: "Upload MMQR", callback_data: "adm:setp:mmqr_file_id" }
        ],
        [{ text: "Back", callback_data: "adm:home", style: "primary" }]
      ]
    });
    return true;
  }
  if (data === "adm:settings" || data === "adm:tog:biz" || data === "adm:tog:protect" || data === "adm:tog:autohours") {
    let curS = settings;
    if (data === "adm:tog:biz") {
      const curMode = curS.biz_autoreply_mode || "on";
      const nextMode = curMode === "on" ? "offline" : curMode === "offline" ? "off" : "on";
      await setSetting(env, "biz_autoreply_mode", nextMode);
      curS = { ...curS, biz_autoreply_mode: nextMode };
    } else if (data === "adm:tog:protect") {
      const nextProt = curS.protect_delivery === "0" ? "1" : "0";
      await setSetting(env, "protect_delivery", nextProt);
      curS = { ...curS, protect_delivery: nextProt };
    } else if (data === "adm:tog:autohours") {
      const nextAuto = curS.auto_hours_enabled === "0" ? "1" : "0";
      await setSetting(env, "auto_hours_enabled", nextAuto);
      if (nextAuto === "1") {
        await setSetting(env, "auto_hours_last_slot", "");
        curS = await getSettings(env, true);
      } else {
        curS = { ...curS, auto_hours_enabled: nextAuto };
      }
    }
    const protectOn = curS.protect_delivery !== "0";
    const autoHoursOn = curS.auto_hours_enabled !== "0";
    const aiOn = curS.ai_enabled !== "0";
    const isOnline = curS.admin_online !== "0";
    const bizMode = curS.biz_autoreply_mode || "on";
    const bizLabel = bizMode === "on" ? "\u{1F7E2} Always ON" : bizMode === "offline" ? "\u{1F319} Offline Only" : "\u{1F534} OFF";
    const offlineMsg = curS.offline_note || "\u1019\u1014\u1000\u103A Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A";
    const text = `<b>Bot Settings</b>
Store: ${escHtml(curS.store_name)}
Admin: ${escHtml(curS.admin_username || "-")}
Status: ${isOnline ? "\u{1F7E2} Online" : "\u{1F319} Offline"}
Auto-Hours: <b>${autoHoursOn ? "\u23F0 ON (9:00 AM Online / 12:30 AM Offline MMT)" : "OFF"}</b>
Personal Auto-Reply: <b>${bizLabel}</b>
Offline Note: <i>${escHtml(offlineMsg)}</i>
Channel: ${escHtml(curS.force_channel || "OFF")}
Protected Delivery: ${protectOn ? "\u{1F512} ON" : "\u{1F513} OFF"}
AI Help: ${aiOn ? "ON" : "OFF"}`;
    await editMessageText(env, admin.telegram_id, msgId, text, {
      inline_keyboard: [
        [
          { text: "Store Name", callback_data: "adm:set:store_name" },
          { text: "Admin @user", callback_data: "adm:set:admin_username" }
        ],
        [
          { text: "Offline Note", callback_data: "adm:set:offline_note" },
          { text: "Force Channel", callback_data: "adm:set:force_channel" }
        ],
        [
          { text: `DM Reply: ${bizLabel}`, callback_data: "adm:tog:biz", style: bizMode === "off" ? "danger" : "success" },
          { text: "DM Greeting", callback_data: "adm:set:biz_greeting" }
        ],
        [
          { text: "Maintenance Note", callback_data: "adm:set:maintenance_note" },
          { text: protectOn ? "\u{1F512} Protect: ON" : "\u{1F513} Protect: OFF", callback_data: "adm:tog:protect", style: protectOn ? "success" : "danger" }
        ],
        [
          { text: autoHoursOn ? "\u23F0 Auto-Hours: ON" : "\u23F0 Auto-Hours: OFF", callback_data: "adm:tog:autohours", style: autoHoursOn ? "success" : "danger" },
          { text: aiOn ? "AI: ON" : "AI: OFF", callback_data: "adm:tog:ai" }
        ],
        [
          { text: isOnline ? "\u{1F7E2} Status: Online" : "\u{1F319} Status: Offline", callback_data: "adm:tog:online", style: isOnline ? "success" : "danger" },
          { text: "Back", callback_data: "adm:home", style: "primary" }
        ]
      ]
    });
    return true;
  }
  if (data === "adm:tog:maint") {
    const next = settings.maintenance_mode === "1" ? "0" : "1";
    await setSetting(env, "maintenance_mode", next);
    await showAdminHome(env, admin.telegram_id, msgId);
    return true;
  }
  if (data === "adm:tog:online") {
    const nextOnline = settings.admin_online === "0";
    const { slotKey } = getCurrentBusinessSlot();
    await setSettingsBatch(env, {
      admin_online: nextOnline ? "1" : "0",
      kpay_enabled: nextOnline ? "1" : "0",
      mmqr_enabled: nextOnline ? "0" : "1",
      auto_hours_last_slot: slotKey
    });
    await showAdminHome(env, admin.telegram_id, msgId);
    return true;
  }
  if (data === "adm:tog:ai") {
    const next = settings.ai_enabled === "0" ? "1" : "0";
    await setSetting(env, "ai_enabled", next);
    invalidateProductsCache();
    await showAdminHome(env, admin.telegram_id, msgId);
    return true;
  }
  if (data.startsWith("adm:set:") || data.startsWith("adm:setp:")) {
    const expectPhoto = data.startsWith("adm:setp:");
    const key = data.split(":")[2];
    await setUserState(env, admin.telegram_id, { action: "admin_set_setting", key, expectPhoto });
    await sendMessage(
      env,
      admin.telegram_id,
      expectPhoto ? `<b>${escHtml(key)}</b> QR \u1015\u102F\u1036 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:` : `<b>${escHtml(key)}</b> \u1010\u1014\u103A\u1016\u102D\u102F\u1038\u1021\u101E\u1005\u103A \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1015\u102D\u1010\u103A\u101B\u1014\u103A <code>OFF</code>):`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("adm:wty:rep:")) {
    const oid = Number(data.split(":")[3]);
    const ord = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first();
    if (!ord) return true;
    await setUserState(env, admin.telegram_id, { action: "admin_warranty_replace", orderId: ord.id });
    await sendMessage(
      env,
      admin.telegram_id,
      `<b>\u{1F501} Warranty Replace \u2014 ${escHtml(ord.order_no)}</b>
Product: ${escHtml(ord.product_name)}

\u1021\u1005\u102C\u1038\u1011\u102D\u102F\u1038\u1015\u1031\u1038\u1019\u101A\u1037\u103A Account / Key \u1021\u101E\u1005\u103A Paste \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("adm:wty:ref:")) {
    const oid = Number(data.split(":")[3]);
    const ord = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(oid).first();
    if (!ord) return true;
    if (ord.status === "refunded") {
      await sendMessage(env, admin.telegram_id, `${ord.order_no} Refund \u1015\u1031\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1015\u102B\u104B`);
      return true;
    }
    await Promise.all([
      env.DB.prepare("UPDATE bot_orders SET status = 'refunded', updated_at = ? WHERE id = ?").bind(nowSec(), ord.id).run(),
      addBalance(env, ord.telegram_id, ord.total_amount),
      upsertWarrantyClaim(env, ord.id, ord.telegram_id, "refunded", "Refunded to Wallet")
    ]);
    await Promise.all([
      sendMessage(
        env,
        ord.telegram_id,
        `<b>\u{1F4B8} Warranty Refund Completed</b>
Order: <code>${escHtml(ord.order_no)}</code>
Product: ${escHtml(ord.product_name)}
Refunded to Wallet: <b>+${fmtMmk(ord.total_amount)}</b>

Wallet \u101C\u1000\u103A\u1000\u103B\u1014\u103A\u1004\u103D\u1031\u1016\u103C\u1004\u1037\u103A \u1015\u103C\u1014\u103A\u101C\u100A\u103A\u101D\u101A\u103A\u101A\u1030\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B`,
        { inline_keyboard: [[{ text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" }]] }
      ),
      sendMessage(
        env,
        admin.telegram_id,
        `Refunded <b>${fmtMmk(ord.total_amount)}</b> to <code>${ord.telegram_id}</code> (${escHtml(ord.order_no)})`
      )
    ]);
    return true;
  }
  if (data.startsWith("adm:wty:rej:")) {
    const oid = Number(data.split(":")[3]);
    await sendMessage(env, admin.telegram_id, "<b>Warranty Reject Reason \u101B\u103D\u1031\u1038\u1015\u102B:</b>", {
      inline_keyboard: [
        [{ text: "\u274C Warranty \u101E\u1000\u103A\u1010\u1019\u103A\u1038\u1000\u102F\u1014\u103A", callback_data: `adm:wty:rejp:${oid}:exp`, style: "danger" }],
        [{ text: "\u274C \u1005\u100A\u103A\u1038\u1000\u1019\u103A\u1038\u1014\u103E\u1004\u1037\u103A \u1019\u1000\u102D\u102F\u1000\u103A\u100A\u102E", callback_data: `adm:wty:rejp:${oid}:rule`, style: "danger" }],
        [{ text: "\u274C Screenshot / \u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A\u1019\u1005\u102F\u1036", callback_data: `adm:wty:rejp:${oid}:info`, style: "danger" }],
        [
          { text: "\u270F\uFE0F Custom Reason", callback_data: `adm:wty:rejp:${oid}:custom`, style: "primary" },
          { text: "Cancel", callback_data: "adm:home", style: "primary" }
        ]
      ]
    });
    return true;
  }
  if (data.startsWith("adm:wty:rejp:")) {
    const parts = data.split(":");
    const oid = Number(parts[3]);
    const code = parts[4] || "custom";
    if (code === "custom") {
      await setUserState(env, admin.telegram_id, { action: "admin_warranty_reject", orderId: oid });
      await sendMessage(env, admin.telegram_id, "Warranty Claim \u1004\u103C\u1004\u103A\u1038\u1015\u101A\u103A\u101B\u1010\u1032\u1037 \u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u1021\u101B\u1004\u103A\u1038 \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:", {
        inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]]
      });
      return true;
    }
    await executeWarrantyReject(env, admin.telegram_id, oid, WTY_REJECT_PRESETS[code] || "Rejected");
    return true;
  }
  if (data === "adm:users" || data === "adm:users:banned") {
    const onlyBanned = data === "adm:users:banned";
    const rows = await env.DB.prepare(
      onlyBanned ? "SELECT * FROM bot_users WHERE banned = 1 ORDER BY updated_at DESC LIMIT 10" : "SELECT * FROM bot_users ORDER BY updated_at DESC LIMIT 8"
    ).all();
    const buttons = rows.results.map((u) => {
      const label = u.username ? `@${u.username}` : u.first_name || String(u.telegram_id);
      return [
        {
          text: `${u.banned ? "\u{1F6AB}" : "\u{1F464}"} ${label.slice(0, 16)} \xB7 ${Math.round(u.balance).toLocaleString("en-US")} Ks`,
          callback_data: `adm:usr:view:${u.telegram_id}`,
          style: u.banned ? "danger" : "primary"
        }
      ];
    });
    buttons.push([
      { text: "\u{1F50D} Search User", callback_data: "adm:usr:search", style: "success" },
      {
        text: onlyBanned ? "All Users" : "\u{1F6AB} Banned List",
        callback_data: onlyBanned ? "adm:users" : "adm:users:banned",
        style: onlyBanned ? "primary" : "danger"
      }
    ]);
    buttons.push([{ text: "Back", callback_data: "adm:home", style: "primary" }]);
    await editMessageText(
      env,
      admin.telegram_id,
      msgId,
      onlyBanned ? `<b>\u{1F6AB} Banned Users (${rows.results.length})</b>

User \u1000\u102D\u102F\u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 Unban \u101C\u102F\u1015\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B` : `<b>Users Manager</b>

User \u1000\u102D\u102F\u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 Wallet \u1021\u1010\u102D\u102F\u1038/\u1021\u101C\u103B\u103E\u1031\u102C\u1037 \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A Ban \u101C\u102F\u1015\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B`,
      { inline_keyboard: buttons }
    );
    return true;
  }
  if (data === "adm:usr:search") {
    await setUserState(env, admin.telegram_id, { action: "admin_search_user" });
    await sendMessage(env, admin.telegram_id, "\u101B\u103E\u102C\u1001\u103B\u1004\u103A\u1010\u1032\u1037 Customer \u104F <b>Telegram ID</b> \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A <b>@username</b> \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:", {
      inline_keyboard: [[{ text: "Cancel", callback_data: "adm:users", style: "danger" }]]
    });
    return true;
  }
  if (data.startsWith("adm:usr:view:")) {
    const tid = Number(data.split(":")[3]);
    await showAdminUserCard(env, admin.telegram_id, tid, msgId);
    return true;
  }
  if (data.startsWith("adm:usr:add:") || data.startsWith("adm:usr:sub:")) {
    const mode = data.startsWith("adm:usr:add:") ? "add" : "sub";
    const tid = Number(data.split(":")[3]);
    await setUserState(env, admin.telegram_id, { action: "admin_user_balance", targetId: tid, mode });
    await sendMessage(
      env,
      admin.telegram_id,
      mode === "add" ? `User <code>${tid}</code> Wallet \u1011\u1032 <b>\u1011\u100A\u1037\u103A\u1019\u100A\u1037\u103A\u1015\u1019\u102C\u100F (MMK)</b> \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1025\u1015\u1019\u102C: <code>10000</code>):` : `User <code>${tid}</code> Wallet \u1019\u103E <b>\u1014\u103E\u102F\u1010\u103A\u1019\u100A\u1037\u103A\u1015\u1019\u102C\u100F (MMK)</b> \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1025\u1015\u1019\u102C: <code>5000</code>):`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "adm:users", style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("adm:usr:ban:")) {
    const tid = Number(data.split(":")[3]);
    const u = await env.DB.prepare("SELECT banned FROM bot_users WHERE telegram_id = ?").bind(tid).first();
    if (!u) return true;
    const nextBanned = u.banned ? 0 : 1;
    await env.DB.prepare("UPDATE bot_users SET banned = ?, updated_at = ? WHERE telegram_id = ?").bind(nextBanned, nowSec(), tid).run();
    invalidateUserCache(tid);
    await showAdminUserCard(env, admin.telegram_id, tid, msgId);
    return true;
  }
  if (data === "adm:broadcast") {
    await setUserState(env, admin.telegram_id, { action: "admin_broadcast" });
    await sendMessage(env, admin.telegram_id, "Customer \u1021\u102C\u1038\u101C\u102F\u1036\u1038\u1006\u102E \u1015\u102D\u102F\u1037\u1019\u101A\u1037\u103A \u1005\u102C \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1015\u102F\u1036 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:", {
      inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]]
    });
    return true;
  }
  return false;
}
async function handleAdminStateMessage(env, msg, admin, state) {
  const text = (msg.text || msg.caption || "").trim();
  const photoId = msg.photo?.length ? msg.photo[msg.photo.length - 1].file_id : void 0;
  if (state.action === "admin_reply_ticket") {
    await setUserState(env, admin.telegram_id, null);
    if (!text && !photoId) return true;
    const body = `<b>Admin Support (Ticket #${state.ticketId}):</b>${text ? `
${escHtml(text)}` : ""}`;
    const replyKb = {
      inline_keyboard: [
        [
          { text: "\u{1F4AC} \u1011\u1015\u103A\u1019\u1031\u1038\u101B\u1014\u103A", callback_data: "sup:live", style: "success" },
          { text: "Home", callback_data: "home:menu", style: "primary" }
        ]
      ]
    };
    if (photoId) await sendPhoto(env, state.targetId, photoId, body, replyKb);
    else await sendMessage(env, state.targetId, body, replyKb);
    await ensureSupportTicketsTable(env);
    const replySnippet = (text || "[Photo]").slice(0, 600);
    await env.DB.prepare(
      "UPDATE bot_support_tickets SET status = 'resolved', message_text = SUBSTR(COALESCE(message_text, '') || CHAR(10) || CHAR(10) || 'Admin: ' || ?, 1, 1800), updated_at = ? WHERE id = ?"
    ).bind(replySnippet, nowSec(), state.ticketId).run();
    void reactMessage(env, msg.chat.id, msg.message_id, "\u{1F44D}");
    await sendMessage(
      env,
      admin.telegram_id,
      `\u2705 Ticket #${state.ticketId} \u1015\u103C\u1014\u103A\u1016\u103C\u1031\u1015\u103C\u102E\u1038 Resolved \u1019\u103E\u1010\u103A\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B`,
      { inline_keyboard: [[{ text: "\u{1F3AB} Tickets", callback_data: "adm:tickets", style: "primary" }]] }
    );
    return true;
  }
  if (state.action === "admin_find_order") {
    await setUserState(env, admin.telegram_id, null);
    const q = text.replace(/^@/, "").trim();
    if (!q) return true;
    const isNum = /^\d+$/.test(q);
    const qUp = `%${q.toUpperCase()}%`;
    const qLo = `%${q.toLowerCase()}%`;
    const [rows, topRows] = await Promise.all([
      isNum ? env.DB.prepare(
        "SELECT * FROM bot_orders WHERE telegram_id = ? OR UPPER(COALESCE(txn_ref, '')) LIKE ? OR UPPER(order_no) LIKE ? ORDER BY created_at DESC LIMIT 8"
      ).bind(Number(q), qUp, qUp).all() : env.DB.prepare(
        "SELECT * FROM bot_orders WHERE UPPER(order_no) LIKE ? OR LOWER(COALESCE(username, '')) LIKE ? OR UPPER(COALESCE(txn_ref, '')) LIKE ? ORDER BY created_at DESC LIMIT 8"
      ).bind(qUp, qLo, qUp).all(),
      isNum ? env.DB.prepare(
        "SELECT * FROM bot_topups WHERE telegram_id = ? OR UPPER(COALESCE(txn_ref, '')) LIKE ? OR UPPER(topup_no) LIKE ? ORDER BY created_at DESC LIMIT 5"
      ).bind(Number(q), qUp, qUp).all() : env.DB.prepare(
        "SELECT * FROM bot_topups WHERE UPPER(topup_no) LIKE ? OR LOWER(COALESCE(username, '')) LIKE ? OR UPPER(COALESCE(txn_ref, '')) LIKE ? ORDER BY created_at DESC LIMIT 5"
      ).bind(qUp, qLo, qUp).all()
    ]);
    if (!rows.results.length && !topRows.results.length) {
      await sendMessage(env, admin.telegram_id, `"<b>${escHtml(q)}</b>" \u1014\u1032\u1037 \u1000\u102D\u102F\u1000\u103A\u1010\u1032\u1037 Order / Top-Up \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B`, {
        inline_keyboard: [
          [{ text: "\u{1F50E} \u1011\u1015\u103A\u101B\u103E\u102C\u1019\u100A\u103A", callback_data: "adm:ord:find", style: "primary" }],
          [{ text: "Admin Panel", callback_data: "adm:home", style: "primary" }]
        ]
      });
      return true;
    }
    if (rows.results.length === 1 && !topRows.results.length) {
      await showAdminOrderDetail(env, admin.telegram_id, rows.results[0].id);
      return true;
    }
    const buttons = rows.results.map((o) => [
      {
        text: `\u{1F4E6} ${o.order_no} \xB7 ${o.status.toUpperCase()} \xB7 ${o.product_name.slice(0, 14)}`,
        callback_data: `adm:ord:view:${o.id}`,
        style: o.status === "delivered" ? "success" : o.status === "rejected" ? "danger" : "primary"
      }
    ]);
    let summaryText = `<b>\u{1F50E} Search Results</b> ("${escHtml(q)}")`;
    if (rows.results.length) {
      summaryText += `
Orders: <b>${rows.results.length}</b>`;
    }
    if (topRows.results.length) {
      summaryText += `

<b>\u{1F4B0} Matched Top-Ups (${topRows.results.length}):</b>`;
      for (const t of topRows.results) {
        const u = t.username ? `@${escHtml(t.username)}` : `ID ${t.telegram_id}`;
        summaryText += `
\u2022 <code>${escHtml(t.topup_no)}</code> \xB7 <b>${fmtMmk(t.amount)}</b> (${escHtml(t.payment_method.toUpperCase())})
  ${u} \xB7 Status: <b>${escHtml(t.status.toUpperCase())}</b>` + (t.txn_ref ? ` \xB7 Ref: <code>${escHtml(t.txn_ref)}</code>` : "");
        if (t.slip_file_id) {
          buttons.push([
            { text: `\u{1F5BC}\uFE0F View Slip ${t.topup_no}`, callback_data: `adm:top:slip:${t.id}`, style: "primary" }
          ]);
        }
        if (t.status === "pending_review") {
          buttons.push([
            { text: `\u2705 Approve ${t.topup_no}`, callback_data: `adm:top:ok:${t.id}`, style: "success" },
            { text: `\u274C Reject ${t.topup_no}`, callback_data: `adm:top:no:${t.id}`, style: "danger" }
          ]);
        }
      }
    }
    buttons.push([{ text: "\u{1F50E} \u1011\u1015\u103A\u101B\u103E\u102C\u1019\u100A\u103A", callback_data: "adm:ord:find", style: "primary" }]);
    await sendMessage(env, admin.telegram_id, summaryText, { inline_keyboard: buttons });
    return true;
  }
  if (state.action === "admin_search_user") {
    await setUserState(env, admin.telegram_id, null);
    const q = text.replace(/^@/, "").trim();
    if (!q) return true;
    const isNum = /^\d+$/.test(q);
    const found = isNum ? await env.DB.prepare("SELECT telegram_id FROM bot_users WHERE telegram_id = ? LIMIT 1").bind(Number(q)).first() : await env.DB.prepare("SELECT telegram_id FROM bot_users WHERE LOWER(username) = LOWER(?) LIMIT 1").bind(q).first();
    if (!found) {
      await sendMessage(env, admin.telegram_id, `User "<code>${escHtml(q)}</code>" \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B`, {
        inline_keyboard: [[{ text: "Back to Users", callback_data: "adm:users", style: "primary" }]]
      });
      return true;
    }
    await showAdminUserCard(env, admin.telegram_id, found.telegram_id);
    return true;
  }
  if (state.action === "admin_user_balance") {
    await setUserState(env, admin.telegram_id, null);
    const amt = Number(text.replace(/[^0-9]/g, ""));
    if (!Number.isInteger(amt) || amt <= 0) {
      await sendMessage(env, admin.telegram_id, "\u1019\u103E\u1014\u103A\u1000\u1014\u103A\u101E\u1031\u102C \u1004\u103D\u1031\u1015\u1019\u102C\u100F \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B\u104B");
      return true;
    }
    if (state.mode === "add") {
      await addBalance(env, state.targetId, amt);
      await Promise.all([
        sendMessage(env, state.targetId, `<b>Wallet Updated</b>
Admin \u1019\u103E <b>+${fmtMmk(amt)}</b> \u1011\u100A\u1037\u103A\u1015\u1031\u1038\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B`),
        showAdminUserCard(env, admin.telegram_id, state.targetId)
      ]);
    } else {
      const ok = await atomicDeductBalance(env, state.targetId, amt);
      if (!ok) {
        await sendMessage(env, admin.telegram_id, "User Wallet \u101C\u1000\u103A\u1000\u103B\u1014\u103A\u1004\u103D\u1031 \u1019\u101C\u102F\u1036\u101C\u1031\u102C\u1000\u103A\u1015\u102B\u104B");
      }
      await showAdminUserCard(env, admin.telegram_id, state.targetId);
    }
    return true;
  }
  if (state.action === "admin_warranty_replace") {
    const ord = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(state.orderId).first();
    if (!ord || !text) {
      await setUserState(env, admin.telegram_id, null);
      return true;
    }
    const warn = isSuspiciousDeliveryKey(text);
    if (warn) {
      await setUserState(env, admin.telegram_id, {
        action: "admin_confirm_deliver_key",
        orderId: ord.id,
        keyText: text,
        isWarranty: true
      });
      await sendMessage(
        env,
        admin.telegram_id,
        `<b>\u26A0\uFE0F Key \u1019\u103E\u102C\u1038\u1015\u102D\u102F\u1037\u1019\u102D\u1014\u102D\u102F\u1004\u103A\u1001\u103C\u1031 \u1005\u1005\u103A\u1006\u1031\u1038\u1010\u103D\u1031\u1037\u101B\u103E\u102D\u1015\u102B\u101E\u100A\u103A</b>
Order: <code>${escHtml(ord.order_no)}</code>
\u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u101B\u1004\u103A\u1038: ${escHtml(warn)}

\u1015\u102D\u102F\u1037\u1019\u100A\u1037\u103A\u1005\u102C: <code>${escHtml(text)}</code>

\u1012\u102E\u1021\u1010\u102D\u102F\u1004\u103A\u1038 \u1021\u1019\u103E\u1014\u103A\u1010\u1000\u101A\u103A \u1015\u102D\u102F\u1037\u1019\u103E\u102C\u101C\u102C\u1038?`,
        {
          inline_keyboard: [
            [
              { text: "\u2705 Confirm Send", callback_data: "adm:key:confirm", style: "danger" },
              { text: "\u270F\uFE0F \u1015\u103C\u1014\u103A\u101B\u102D\u102F\u1000\u103A\u1019\u100A\u103A", callback_data: "adm:key:retry", style: "success" }
            ]
          ]
        }
      );
      return true;
    }
    await setUserState(env, admin.telegram_id, null);
    await deliverWarrantyReplacement(env, admin.telegram_id, ord, text);
    return true;
  }
  if (state.action === "admin_warranty_reject") {
    await setUserState(env, admin.telegram_id, null);
    await executeWarrantyReject(env, admin.telegram_id, state.orderId, text);
    return true;
  }
  if (state.action === "admin_deliver_key") {
    const order = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(state.orderId).first();
    if (!order) {
      await setUserState(env, admin.telegram_id, null);
      return true;
    }
    const warn = isSuspiciousDeliveryKey(text);
    if (warn) {
      await setUserState(env, admin.telegram_id, {
        action: "admin_confirm_deliver_key",
        orderId: order.id,
        keyText: text,
        isWarranty: false
      });
      await sendMessage(
        env,
        admin.telegram_id,
        `<b>\u26A0\uFE0F Key \u1019\u103E\u102C\u1038\u1015\u102D\u102F\u1037\u1019\u102D\u1014\u102D\u102F\u1004\u103A\u1001\u103C\u1031 \u1005\u1005\u103A\u1006\u1031\u1038\u1010\u103D\u1031\u1037\u101B\u103E\u102D\u1015\u102B\u101E\u100A\u103A</b>
Order: <code>${escHtml(order.order_no)}</code>
\u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u101B\u1004\u103A\u1038: ${escHtml(warn)}

\u1015\u102D\u102F\u1037\u1019\u100A\u1037\u103A\u1005\u102C: <code>${escHtml(text)}</code>

\u1012\u102E\u1021\u1010\u102D\u102F\u1004\u103A\u1038 \u1021\u1019\u103E\u1014\u103A\u1010\u1000\u101A\u103A \u1015\u102D\u102F\u1037\u1019\u103E\u102C\u101C\u102C\u1038?`,
        {
          inline_keyboard: [
            [
              { text: "\u2705 Confirm Send", callback_data: "adm:key:confirm", style: "danger" },
              { text: "\u270F\uFE0F \u1015\u103C\u1014\u103A\u101B\u102D\u102F\u1000\u103A\u1019\u100A\u103A", callback_data: "adm:key:retry", style: "success" }
            ]
          ]
        }
      );
      return true;
    }
    await setUserState(env, admin.telegram_id, null);
    await deliverOrderToCustomer(env, order, text, admin.telegram_id);
    return true;
  }
  if (state.action === "admin_ping_order_buyer") {
    await setUserState(env, admin.telegram_id, null);
    if (!text && !photoId) return true;
    const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(state.orderId).first();
    if (!o) {
      await sendMessage(env, admin.telegram_id, "Order \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B");
      return true;
    }
    void reactMessage(env, msg.chat.id, msg.message_id, "\u{1F44D}");
    await sendOrderBuyerPing(env, admin.telegram_id, o, text, photoId);
    return true;
  }
  if (state.action === "admin_set_order_note") {
    await setUserState(env, admin.telegram_id, null);
    await setAdminOrderNote(env, state.orderId, text);
    await showAdminOrderDetail(env, admin.telegram_id, state.orderId);
    return true;
  }
  if (state.action === "admin_reject_order") {
    await setUserState(env, admin.telegram_id, null);
    await executeOrderReject(env, admin.telegram_id, state.orderId, text || "Rejected by Admin");
    return true;
  }
  if (state.action === "admin_reject_topup") {
    await setUserState(env, admin.telegram_id, null);
    await executeTopupReject(env, admin.telegram_id, state.topupId, text || "Rejected");
    return true;
  }
  if (state.action === "admin_add_product") {
    const d = { ...state.draft };
    if (state.step === 1) {
      d.category = text;
      await setUserState(env, admin.telegram_id, { action: "admin_add_product", step: 2, draft: d });
      await sendMessage(env, admin.telegram_id, "<b>(2/6)</b> Product Name \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:");
      return true;
    }
    if (state.step === 2) {
      d.name = text;
      await setUserState(env, admin.telegram_id, { action: "admin_add_product", step: 3, draft: d });
      await sendMessage(env, admin.telegram_id, "<b>(3/6)</b> Sell Cost (MMK) \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1025\u1015\u1019\u102C: <code>50000 40000</code>):");
      return true;
    }
    if (state.step === 3) {
      const nums = text.split(/\s+/).map((x) => Number(x.replace(/[^0-9]/g, "")));
      const price = nums[0] || 0;
      const cost = nums[1] || 0;
      if (price < 500) {
        await sendMessage(env, admin.telegram_id, "\u1025\u1015\u1019\u102C: <code>50000 40000</code>");
        return true;
      }
      d.price = price;
      d.cost_mmk = cost;
      await setUserState(env, admin.telegram_id, { action: "admin_add_product", step: 4, draft: d });
      await sendMessage(env, admin.telegram_id, "<b>(4/6)</b> Warranty \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1025\u1015\u1019\u102C: <code>24H Warranty</code>):");
      return true;
    }
    if (state.step === 4) {
      d.warranty = text || "24H Warranty";
      await setUserState(env, admin.telegram_id, { action: "admin_add_product", step: 5, draft: d });
      await sendMessage(env, admin.telegram_id, "<b>(5/6)</b> Description \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B (\u1019\u1011\u100A\u1037\u103A\u101B\u1004\u103A <code>-</code>):");
      return true;
    }
    if (state.step === 5) {
      d.description = text === "-" ? "" : text;
      await setUserState(env, admin.telegram_id, { action: "admin_add_product", step: 6, draft: d });
      await sendMessage(env, admin.telegram_id, "<b>(6/6)</b> Usage Guide / \u1021\u101E\u102F\u1036\u1038\u1015\u103C\u102F\u1014\u100A\u103A\u1038 (\u1019\u1011\u100A\u1037\u103A\u101B\u1004\u103A <code>-</code>):");
      return true;
    }
    if (state.step === 6) {
      const usage = text === "-" ? "" : text;
      const now = nowSec();
      await env.DB.prepare(
        `INSERT INTO bot_products (category, name, price, cost_mmk, stock, warranty, description, usage_guide, delivery_type, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, 99, ?, ?, ?, 'dropship', 1, ?, ?)`
      ).bind(
        String(d.category),
        String(d.name),
        Number(d.price),
        Number(d.cost_mmk || 0),
        String(d.warranty || "24H Warranty"),
        String(d.description || ""),
        usage,
        now,
        now
      ).run();
      invalidateProductsCache();
      await setUserState(env, admin.telegram_id, null);
      await sendMessage(
        env,
        admin.telegram_id,
        `Added: <b>${escHtml(String(d.name))}</b> (${fmtMmk(Number(d.price))})`,
        { inline_keyboard: [[{ text: "Admin Panel", callback_data: "adm:home", style: "primary" }]] }
      );
      return true;
    }
  }
  if (state.action === "admin_add_keys") {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const now = nowSec();
    for (const key of lines) {
      await env.DB.prepare(
        "INSERT INTO bot_stock_keys (product_id, key_text, used, created_at) VALUES (?, ?, 0, ?)"
      ).bind(state.productId, key, now).run();
    }
    const cnt = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM bot_stock_keys WHERE product_id = ? AND used = 0"
    ).bind(state.productId).first();
    await env.DB.prepare(
      "UPDATE bot_products SET stock = ?, delivery_type = 'stock', updated_at = ? WHERE id = ?"
    ).bind(cnt?.cnt ?? 0, now, state.productId).run();
    await setUserState(env, admin.telegram_id, null);
    await sendMessage(
      env,
      admin.telegram_id,
      `Added <b>${lines.length}</b> keys (Stock: ${cnt?.cnt ?? 0})`,
      { inline_keyboard: [[{ text: "Admin Panel", callback_data: "adm:home", style: "primary" }]] }
    );
    return true;
  }
  if (state.action === "admin_add_source") {
    await connectSupplierFromMessage(env, admin.telegram_id, msg, true);
    return true;
  }
  if (state.action === "admin_set_fx") {
    const settings = await getSettings(env);
    const nums = text.trim().split(/\s+/).map((x) => Number(x.replace(/[^0-9]/g, "")));
    const fx = nums[0] || 0;
    const prof = nums.length >= 2 && Number.isFinite(nums[1]) ? nums[1] : Number(settings.profit_mmk || 1e4);
    if (fx < 1e3) {
      await sendMessage(env, admin.telegram_id, "\u1025\u1015\u1019\u102C: <code>5400 10000</code> \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A <code>5400</code>");
      return true;
    }
    await Promise.all([
      setSetting(env, "fx_rate", String(fx)),
      setSetting(env, "profit_mmk", String(prof))
    ]);
    const updated = await repriceAllByFx(env, fx, prof);
    invalidateProductsCache();
    await setUserState(env, admin.telegram_id, null);
    await sendMessage(
      env,
      admin.telegram_id,
      `<b>Updated!</b>
1 USDT = <b>${fx.toLocaleString("en-US")} MMK</b> \xB7 Profit: <b>${prof.toLocaleString("en-US")} MMK</b>
Example: $1 = <b>${fmtMmk(calcMmkPrice(1, fx, prof))}</b>
Repriced <b>${updated}</b> products.`,
      { inline_keyboard: [[{ text: "Admin Panel", callback_data: "adm:home", style: "primary" }]] }
    );
    return true;
  }
  if (state.action === "admin_set_setting") {
    if (state.expectPhoto) {
      if (!photoId) {
        await sendMessage(env, admin.telegram_id, "QR \u1015\u102F\u1036 (Photo) \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B");
        return true;
      }
      await setSetting(env, state.key, photoId);
    } else {
      const val = text.toUpperCase() === "OFF" ? "" : text;
      await setSetting(env, state.key, val);
    }
    await setUserState(env, admin.telegram_id, null);
    await sendMessage(env, admin.telegram_id, `Saved: <b>${escHtml(state.key)}</b>`, {
      inline_keyboard: [[{ text: "Admin Panel", callback_data: "adm:home", style: "primary" }]]
    });
    return true;
  }
  if (state.action === "admin_broadcast") {
    void sendChatAction(env, admin.telegram_id, "typing");
    await setUserState(env, admin.telegram_id, null);
    const users = await env.DB.prepare("SELECT telegram_id FROM bot_users WHERE banned = 0").all();
    let ok = 0;
    let fail = 0;
    for (const u of users.results) {
      const sent = photoId ? await sendPhoto(env, u.telegram_id, photoId, escHtml(text)) : await sendMessage(env, u.telegram_id, escHtml(text));
      if (sent.ok) ok++;
      else fail++;
    }
    await sendMessage(
      env,
      admin.telegram_id,
      `Broadcast Done \u2014 Sent: <b>${ok}</b> \xB7 Failed: <b>${fail}</b>`,
      { inline_keyboard: [[{ text: "Admin Panel", callback_data: "adm:home", style: "primary" }]] }
    );
    return true;
  }
  return false;
}
async function connectSupplierFromMessage(env, adminId, msg, clearState = false) {
  const parsed = await parseSupplierInputSmart(env, msg);
  if (!parsed) {
    if (clearState) {
      await sendMessage(
        env,
        adminId,
        "API Key \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A API URL \u1015\u102B\u1010\u1032\u1037 Supplier \u1005\u102C\u1000\u102D\u102F Forward (\u101E\u102D\u102F\u1037) Paste \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B"
      );
    }
    return false;
  }
  if (/[•*]{3,}/.test(parsed.apiKey || "")) {
    if (clearState) await setUserState(env, adminId, null);
    await sendMessage(
      env,
      adminId,
      `\u26A0\uFE0F <b>Masked API Key \u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u1010\u101A\u103A (${escHtml(parsed.name)})</b>
<code>${escHtml(parsed.apiKey)}</code>

\u1021\u1005\u1000\u103A (\u2022\u2022\u2022\u2022) \u1014\u1032\u1037 \u1016\u102F\u1036\u1038\u1011\u102C\u1038\u1010\u1032\u1037 Key \u1014\u1032\u1037 \u1001\u103B\u102D\u1010\u103A\u101C\u102D\u102F\u1037\u1019\u101B\u1015\u102B\u1018\u1030\u1038\u104B Supplier Bot \u1011\u1032\u1019\u103E\u102C <b>Reissue / Create API Key</b> \u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 Key \u1021\u1015\u103C\u100A\u1037\u103A\u1021\u1005\u102F\u1036\u1015\u1031\u102B\u103A\u1010\u1032\u1037\u1005\u102C\u1000\u102D\u102F \u1011\u1015\u103A Forward \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B`,
      { inline_keyboard: [[{ text: "Supplier APIs", callback_data: "adm:sources", style: "primary" }]] }
    );
    return true;
  }
  const settings = await getSettings(env);
  const fx = Number(settings.fx_rate || 5400);
  const prof = Number(settings.profit_mmk || 1e4);
  let sid = 0;
  if (parsed.apiKey) {
    const existing = await env.DB.prepare("SELECT id FROM bot_sources WHERE api_key = ? LIMIT 1").bind(parsed.apiKey).first();
    if (existing) {
      sid = existing.id;
      await env.DB.prepare(
        "UPDATE bot_sources SET name = ?, base_url = ?, auth_header = ?, active = 1 WHERE id = ?"
      ).bind(parsed.name, parsed.baseUrl, parsed.authHeader, sid).run();
    }
  }
  if (!sid) {
    const res = await env.DB.prepare(
      "INSERT INTO bot_sources (name, base_url, api_key, auth_header, fx_rate, profit_mmk, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)"
    ).bind(parsed.name, parsed.baseUrl, parsed.apiKey, parsed.authHeader, fx, prof, nowSec()).run();
    sid = Number(res.meta?.last_row_id);
  }
  if (clearState) await setUserState(env, adminId, null);
  await sendMessage(env, adminId, `Connecting <b>${escHtml(parsed.name)}</b>...`);
  let syncRes = null;
  try {
    const src = await env.DB.prepare("SELECT * FROM bot_sources WHERE id = ?").bind(sid).first();
    syncRes = src ? await syncSupplierSource(env, src, parsed.docsUrl) : null;
  } catch (err) {
    syncRes = {
      ok: false,
      total: 0,
      created: 0,
      updated: 0,
      skipped: 0,
      error: err instanceof Error ? err.message : "sync_exception"
    };
  }
  invalidateProductsCache();
  await sendMessage(
    env,
    adminId,
    syncRes?.ok ? `<b>Connected & Synced (${escHtml(parsed.name)})</b>
Total: ${syncRes.total} \xB7 New: ${syncRes.created} \xB7 Updated: ${syncRes.updated}` : `<b>Saved (${escHtml(parsed.name)}) \u2014 Sync Failed</b>
<code>${escHtml(syncRes?.error || "check URL/key")}</code>`,
    {
      inline_keyboard: [
        [
          { text: "Pick Products", callback_data: "adm:prods:0", style: "success" },
          { text: "Supplier APIs", callback_data: "adm:sources", style: "primary" }
        ]
      ]
    }
  );
  return true;
}

// src/index.ts
var seenUpdates = /* @__PURE__ */ new Set();
var bizReplyCooldown = /* @__PURE__ */ new Map();
var userRateLimit = /* @__PURE__ */ new Map();
function checkRateLimit(env, userId) {
  if (isAdmin(env, userId)) return "ok";
  const now = Date.now();
  let rec = userRateLimit.get(userId);
  if (!rec || now >= rec.resetAt) {
    rec = { count: 1, resetAt: now + 1e4, warnedAt: rec?.warnedAt || 0 };
    userRateLimit.set(userId, rec);
    if (userRateLimit.size > 1e3) {
      const firstKey = userRateLimit.keys().next().value;
      if (firstKey !== void 0) userRateLimit.delete(firstKey);
    }
    return "ok";
  }
  rec.count++;
  if (rec.count <= 20) return "ok";
  if (now - rec.warnedAt > 3e4) {
    rec.warnedAt = now;
    return "warn";
  }
  return "drop";
}
var BIZ_HUMAN_PAUSE_SEC = 7200;
var BIZ_PAUSE_CACHE_BASE = "https://tmtech-cache.internal/biz-pause/";
var bizHumanPause = /* @__PURE__ */ new Map();
async function setBizHumanPause(chatId) {
  const exp = Date.now() + BIZ_HUMAN_PAUSE_SEC * 1e3;
  bizHumanPause.set(chatId, exp);
  if (bizHumanPause.size > 500) {
    const first = bizHumanPause.keys().next().value;
    if (first !== void 0) bizHumanPause.delete(first);
  }
  try {
    const cache = caches.default;
    if (cache) {
      await cache.put(
        new Request(BIZ_PAUSE_CACHE_BASE + String(chatId)),
        new Response("1", { headers: { "cache-control": `max-age=${BIZ_HUMAN_PAUSE_SEC}` } })
      );
    }
  } catch {
  }
}
async function isBizHumanPaused(chatId) {
  const now = Date.now();
  const localExp = bizHumanPause.get(chatId);
  if (localExp && localExp > now) return true;
  if (localExp && localExp <= now) bizHumanPause.delete(chatId);
  try {
    const cache = caches.default;
    if (!cache) return false;
    const hit = await cache.match(new Request(BIZ_PAUSE_CACHE_BASE + String(chatId)));
    if (hit) {
      bizHumanPause.set(chatId, now + 10 * 60 * 1e3);
      return true;
    }
  } catch {
  }
  return false;
}
function markSeen(updateId) {
  if (seenUpdates.has(updateId)) return false;
  seenUpdates.add(updateId);
  if (seenUpdates.size > 500) {
    const first = seenUpdates.values().next().value;
    if (first !== void 0) seenUpdates.delete(first);
  }
  return true;
}
async function processUpdate(env, update, preHandled = false) {
  if (!preHandled && !markSeen(update.update_id)) return;
  if (update.business_message && update.business_message.business_connection_id) {
    const bm = update.business_message;
    const senderId = bm.from?.id;
    if (!senderId) return;
    if (isAdmin(env, senderId)) {
      await setBizHumanPause(bm.chat.id);
      return;
    }
    if (await isBizHumanPaused(bm.chat.id)) return;
    const settings = await getSettings(env);
    const mode = settings.biz_autoreply_mode || "on";
    if (mode === "off") return;
    if (mode === "offline" && settings.admin_online !== "0") return;
    const nowMs = Date.now();
    const lastSent = bizReplyCooldown.get(bm.chat.id) || 0;
    if (nowMs - lastSent < 5 * 60 * 1e3) return;
    bizReplyCooldown.set(bm.chat.id, nowMs);
    const storeName = settings.store_name || "TM-Tech Store";
    const isOffline = settings.admin_online === "0";
    const customBiz = (settings.biz_greeting || "").trim();
    const defaultBiz = isOffline ? `<b>${escHtml(storeName)}</b>

\u{1F319} Admin \u101C\u1000\u103A\u101B\u103E\u102D Offline \u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B \u1021\u1031\u102C\u1000\u103A\u1000 Bot \u1011\u1032\u1019\u103E\u102C 24/7 \u1008\u1031\u1038\u1000\u103C\u100A\u1037\u103A\u1015\u103C\u102E\u1038 Auto \u101D\u101A\u103A\u101A\u1030\u1011\u102C\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A \u2014 Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A\u104B` : `<b>${escHtml(storeName)}</b>

\u1019\u1004\u103A\u1039\u1002\u101C\u102C\u1015\u102B! \u1008\u1031\u1038\u1014\u103E\u102F\u1014\u103A\u1038\u1000\u103C\u100A\u1037\u103A\u101B\u1014\u103A\u1014\u103E\u1004\u1037\u103A \u1021\u1019\u103C\u1014\u103A\u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A \u1021\u1031\u102C\u1000\u103A\u1000 Shop Bot \u1000\u102D\u102F \u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 \u101D\u101A\u103A\u101A\u1030\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B Admin \u101C\u100A\u103A\u1038 \u1019\u1000\u103C\u102C\u1001\u1004\u103A \u1015\u103C\u1014\u103A\u1016\u103C\u1031\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B`;
    const botUname = await getBotUsername(env);
    const kb = botUname ? {
      inline_keyboard: [
        [{ text: "\u{1F6CD} Shop Bot \u1019\u103E\u102C \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", url: `https://t.me/${botUname}?start=biz`, style: "primary" }]
      ]
    } : void 0;
    await sendMessage(env, bm.chat.id, customBiz ? escHtml(customBiz) : defaultBiz, kb, {
      business_connection_id: bm.business_connection_id
    });
    return;
  }
  const genStopTop = update.message_generation_stopped;
  const genStopMsg = update.message?.message_generation_stopped;
  if (genStopTop || genStopMsg) {
    const stopChatId = genStopTop?.chat?.id ?? genStopTop?.from?.id ?? update.message?.chat.id;
    const stopDraftId = genStopTop?.draft_id ?? genStopMsg?.draft_id;
    if (stopChatId) await markAiStreamStopped(stopChatId, stopDraftId);
    return;
  }
  if (update.callback_query) {
    const cb = update.callback_query;
    if (!preHandled) {
      if (cb.data?.startsWith("ai:stop:")) {
        const stopDraftId = Number(cb.data.split(":")[2]) || void 0;
        await markAiStreamStopped(cb.from.id, stopDraftId);
        void answerCallback(env, cb.id, "\u23F9 AI \u1016\u103C\u1031\u1000\u103C\u102C\u1038\u1019\u103E\u102F\u1000\u102D\u102F \u101B\u1015\u103A\u1010\u1014\u1037\u103A\u101C\u102D\u102F\u1000\u103A\u1015\u102B\u1015\u103C\u102E\u104B");
        return;
      }
      const rl = checkRateLimit(env, cb.from.id);
      if (rl !== "ok") {
        void answerCallback(env, cb.id, rl === "warn" ? "\u23F3 \u1001\u100F\u1005\u1031\u102C\u1004\u1037\u103A\u1015\u103C\u102E\u1038\u1019\u103E \u1015\u103C\u1014\u103A\u1014\u103E\u102D\u1015\u103A\u1015\u1031\u1038\u1015\u102B\u104B" : void 0);
        return;
      }
      void answerCallback(env, cb.id);
    }
    const [user, settings] = await Promise.all([getUserFast(env, cb.from), getSettings(env)]);
    if (user.banned) return;
    const adminUser = isAdmin(env, user.telegram_id);
    if (adminUser) {
      if (await handleAdminCallback(env, cb, user, settings)) return;
    } else if (settings.maintenance_mode === "1") {
      const mNote = (settings.maintenance_note || "").trim() || "\u1006\u102D\u102F\u1004\u103A\u1001\u100F\u1015\u103C\u1004\u103A\u1006\u1004\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A \u2014 \u1019\u1000\u103C\u102C\u1001\u1004\u103A \u1015\u103C\u1014\u103A\u1016\u103D\u1004\u1037\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B";
      await sendMessage(env, user.telegram_id, `\u{1F527} <b>Maintenance Mode</b>

${escHtml(mNote)}`);
      return;
    }
    await handleCustomerCallback(env, cb, user, settings);
    return;
  }
  if (update.message && update.message.from && update.message.chat.type === "private") {
    const msg = update.message;
    if (!preHandled) {
      const rl = checkRateLimit(env, msg.from.id);
      if (rl !== "ok") {
        if (rl === "warn") {
          await sendMessage(env, msg.chat.id, "\u23F3 \u1005\u102C\u1015\u102D\u102F\u1037\u1014\u103E\u102F\u1014\u103A\u1038 \u1021\u101B\u1019\u103A\u1038\u1019\u103C\u1014\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B \u1001\u100F\u1005\u1031\u102C\u1004\u1037\u103A\u1015\u103C\u102E\u1038\u1019\u103E \u1015\u103C\u1014\u103A\u1005\u1019\u103A\u1038\u1015\u1031\u1038\u1015\u102B\u104B");
        }
        return;
      }
    }
    const text = (msg.text || "").trim();
    const isStart = text.startsWith("/start");
    const [user, settings] = await Promise.all([
      getUserFast(env, msg.from, isStart),
      getSettings(env)
    ]);
    if (user.banned) return;
    const adminUser = isAdmin(env, user.telegram_id);
    if (!adminUser && settings.maintenance_mode === "1") {
      const mNote = (settings.maintenance_note || "").trim() || "\u1006\u102D\u102F\u1004\u103A\u1001\u100F\u1015\u103C\u1004\u103A\u1006\u1004\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A \u2014 \u1019\u1000\u103C\u102C\u1001\u1004\u103A \u1015\u103C\u1014\u103A\u1016\u103D\u1004\u1037\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B";
      await sendMessage(env, user.telegram_id, `\u{1F527} <b>Maintenance Mode</b>

${escHtml(mNote)}`);
      return;
    }
    if (isStart) {
      if (!await ensureChannelJoined(env, user.telegram_id, settings)) return;
      await showMainMenu(env, user, settings);
      return;
    }
    if (text === "/admin" && adminUser) {
      await showAdminHome(env, user.telegram_id);
      return;
    }
    if (text === "/orders") {
      await showOrderHistory(env, user.telegram_id, 0);
      return;
    }
    if (text.startsWith("/track")) {
      const code = text.replace(/^\/track(@\w+)?/i, "").trim().toUpperCase();
      if (!code) {
        await sendMessage(
          env,
          user.telegram_id,
          "Order \u1014\u1036\u1015\u102B\u1010\u103A\u1011\u100A\u1037\u103A\u1015\u103C\u102E\u1038 \u1005\u1005\u103A\u1006\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B\n\u1025\u1015\u1019\u102C: <code>/track ORD-XXXXXX</code>"
        );
        return;
      }
      const row = await env.DB.prepare(
        "SELECT id FROM bot_orders WHERE UPPER(order_no) = ? AND telegram_id = ? LIMIT 1"
      ).bind(code, user.telegram_id).first();
      if (!row) {
        await sendMessage(
          env,
          user.telegram_id,
          `Order <code>${escHtml(code)}</code> \u1000\u102D\u102F \u101E\u1004\u1037\u103A\u1021\u1000\u1031\u102C\u1004\u1037\u103A\u1011\u1032\u1010\u103D\u1004\u103A \u1019\u1010\u103D\u1031\u1037\u1015\u102B\u104B`
        );
        return;
      }
      await showOrderDetail(env, user.telegram_id, row.id);
      return;
    }
    if (text === "/wallet") {
      await showWalletHome(env, user);
      return;
    }
    if (text.startsWith("/search")) {
      const q = text.replace(/^\/search\s*/i, "");
      await handleSearchQuery(env, user.telegram_id, q);
      return;
    }
    if (text === "/ai" || text.startsWith("/ai ")) {
      if (settings.ai_enabled === "0") {
        await sendMessage(env, user.telegram_id, "AI Support \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B Admin \u1006\u102E \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1019\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B");
        return;
      }
      await setUserState(env, user.telegram_id, { action: "ai_chat" });
      const q = text.replace(/^\/ai\s*/i, "").trim();
      if (q) {
        const fakeMsg = { ...msg, text: q };
        await handleCustomerStateMessage(env, fakeMsg, user, { action: "ai_chat" }, settings);
        return;
      }
      await sendMessage(
        env,
        user.telegram_id,
        "<b>\u{1F916} AI \u1008\u1031\u1038\u101D\u101A\u103A\u1021\u1000\u103C\u1036\u1015\u1031\u1038 / FAQ</b>\n\u101C\u102D\u102F\u1001\u103B\u1004\u103A\u1010\u1032\u1037 App\u104A Budget (\u1025\u1015\u1019\u102C '10,000 Ks \u1021\u1031\u102C\u1000\u103A Video Edit \u1018\u102C\u101B\u103E\u102D\u101C\u1032') \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1019\u1031\u1038\u1001\u103B\u1004\u103A\u1010\u102C \u1019\u103C\u1014\u103A\u1019\u102C\u101C\u102D\u102F \u101B\u102D\u102F\u1000\u103A\u1019\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A:",
        {
          inline_keyboard: [
            [{ text: "\u{1F4AC} Admin Support", callback_data: "sup:live", style: "success" }],
            [{ text: "Home", callback_data: "home:menu", style: "primary" }]
          ]
        }
      );
      return;
    }
    if (adminUser && msg.reply_to_message) {
      if (await handleAdminReplyMessage(env, msg, user.telegram_id)) return;
    }
    const state = parseUserState(user.state);
    if (state) {
      if (adminUser && state.action.startsWith("admin_")) {
        if (await handleAdminStateMessage(env, msg, user, state)) return;
      }
      if (await handleCustomerStateMessage(env, msg, user, state, settings)) return;
    }
    if (adminUser && isLikelySupplierForward(msg)) {
      if (await connectSupplierFromMessage(env, user.telegram_id, msg, false)) return;
    }
    if (!await ensureChannelJoined(env, user.telegram_id, settings)) return;
    if (settings.ai_enabled !== "0" && text.length >= 2 && !text.startsWith("/")) {
      await handleCustomerStateMessage(env, msg, user, { action: "ai_chat" }, settings);
      return;
    }
    await showMainMenu(env, user, settings);
  }
}
var index_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    setWorkerOrigin(url.origin);
    if ((url.pathname === "/webhooks/mmpay" || url.pathname === "/webhooks/mmpay-callback") && request.method === "POST") {
      return handleMmPayWebhook(request, env);
    }
    if (url.pathname === "/webhooks/bank-sms" && request.method === "POST") {
      return handleBankSmsWebhook(request, env);
    }
    if (url.pathname === "/health") {
      return Response.json({ ok: true, bot: "tmtech-telegram-bot" });
    }
    if (url.pathname === "/setup-webhook") {
      const provided = url.searchParams.get("secret") || "";
      if (!env.WEBHOOK_SECRET || provided !== env.WEBHOOK_SECRET) {
        return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
      }
      const webhookUrl = `${url.origin}/webhook`;
      const res = await setWebhook(env, webhookUrl, env.WEBHOOK_SECRET);
      return Response.json({ ...res, webhookUrl });
    }
    if (url.pathname === "/webhook" && request.method === "POST") {
      if (env.WEBHOOK_SECRET) {
        const hdr = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
        if (hdr !== env.WEBHOOK_SECRET) {
          return new Response("Forbidden", { status: 403 });
        }
      }
      let update;
      try {
        update = await request.json();
      } catch {
        return new Response("Bad Request", { status: 400 });
      }
      if (!markSeen(update.update_id)) {
        return new Response("OK", { status: 200 });
      }
      if (update.callback_query) {
        const cb = update.callback_query;
        if (cb.data?.startsWith("ai:stop:")) {
          const stopDraftId = Number(cb.data.split(":")[2]) || void 0;
          ctx.waitUntil(markAiStreamStopped(cb.from.id, stopDraftId));
          return Response.json({
            method: "answerCallbackQuery",
            callback_query_id: cb.id,
            text: "\u23F9 AI \u1016\u103C\u1031\u1000\u103C\u102C\u1038\u1019\u103E\u102F\u1000\u102D\u102F \u101B\u1015\u103A\u1010\u1014\u1037\u103A\u101C\u102D\u102F\u1000\u103A\u1015\u102B\u1015\u103C\u102E\u104B"
          });
        }
        const rl = checkRateLimit(env, cb.from.id);
        if (rl !== "ok") {
          return Response.json({
            method: "answerCallbackQuery",
            callback_query_id: cb.id,
            ...rl === "warn" ? { text: "\u23F3 \u1001\u100F\u1005\u1031\u102C\u1004\u1037\u103A\u1015\u103C\u102E\u1038\u1019\u103E \u1015\u103C\u1014\u103A\u1014\u103E\u102D\u1015\u103A\u1015\u1031\u1038\u1015\u102B\u104B" } : {}
          });
        }
        ctx.waitUntil(
          processUpdate(env, update, true).catch((err) => console.error("update error:", err))
        );
        return Response.json({
          method: "answerCallbackQuery",
          callback_query_id: cb.id
        });
      }
      if (update.message && update.message.from && update.message.chat.type === "private") {
        const rl = checkRateLimit(env, update.message.from.id);
        if (rl !== "ok") {
          if (rl === "warn") {
            return Response.json({
              method: "sendMessage",
              chat_id: update.message.chat.id,
              text: "\u23F3 \u1005\u102C\u1015\u102D\u102F\u1037\u1014\u103E\u102F\u1014\u103A\u1038 \u1021\u101B\u1019\u103A\u1038\u1019\u103C\u1014\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B \u1001\u100F\u1005\u1031\u102C\u1004\u1037\u103A\u1015\u103C\u102E\u1038\u1019\u103E \u1015\u103C\u1014\u103A\u1005\u1019\u103A\u1038\u1015\u1031\u1038\u1015\u102B\u104B"
            });
          }
          return new Response("OK", { status: 200 });
        }
        ctx.waitUntil(
          processUpdate(env, update, true).catch((err) => console.error("update error:", err))
        );
        return new Response("OK", { status: 200 });
      }
      ctx.waitUntil(
        processUpdate(env, update, true).catch((err) => console.error("update error:", err))
      );
      return new Response("OK", { status: 200 });
    }
    return new Response("TM-Tech Bot Active", { status: 200 });
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(Promise.all([runCleanupCron(env), syncAllActiveSuppliers(env)]));
  }
};
export {
  StockLocker,
  SupplierRetryWorkflow,
  index_default as default
};