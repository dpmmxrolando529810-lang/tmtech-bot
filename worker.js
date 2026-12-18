// src/tg.ts
function escHtml(text) {
  return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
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
  const res = await tgCall(env, "sendMessage", {
    chat_id: chatId,
    text: text.slice(0, 4090),
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...replyMarkup ? { reply_markup: replyMarkup } : {},
    ...extra ?? {}
  });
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
    allowed_updates: ["message", "callback_query"],
    ...secretToken ? { secret_token: secretToken } : {}
  });
  await tgCall(env, "setMyCommands", {
    commands: [
      { command: "start", description: "\u1015\u1004\u103A\u1019 Menu \u1016\u103D\u1004\u1037\u103A\u101B\u1014\u103A" },
      { command: "orders", description: "\u1000\u103B\u103D\u1014\u103A\u102F\u1015\u103A\u104F Order \u1019\u103B\u102C\u1038\u1000\u103C\u100A\u1037\u103A\u101B\u1014\u103A" },
      { command: "wallet", description: "Wallet \u101C\u1000\u103A\u1000\u103B\u1014\u103A\u1004\u103D\u1031 / \u1004\u103D\u1031\u1016\u103C\u100A\u1037\u103A\u101B\u1014\u103A" }
    ]
  });
  return { ok: res.ok, description: res.description };
}
async function deleteMessage(env, chatId, messageId) {
  await tgCall(env, "deleteMessage", { chat_id: chatId, message_id: messageId });
}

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
    if (IGNORE_HOST_RE.test(u.hostname)) return true;
    return DOCS_URL_RE.test(u.pathname);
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
  if (/\b(psk_|tgb_)[A-Za-z0-9_\-]{8,}/i.test(text)) return true;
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
  const known = text.match(/\b((?:psk|tgb|sk|pk|ak|api|key|tok)_[A-Za-z0-9_\-]{10,200})\b/i);
  if (known) return known[1];
  let stripped = text;
  for (const u of urls) stripped = stripped.split(u).join(" ");
  stripped = stripped.replace(/\b(?:GET|POST|PUT|DELETE)\s+\/[A-Za-z0-9_\-./]+/gi, " ");
  const labeled = stripped.match(
    /(?:your\s+)?(?:api[\s_-]?key|api[\s_-]?token|access[\s_-]?token|auth[\s_-]?token|secret[\s_-]?key|bearer|token|key)\s*(?:is)?\s*[:=\n]+\s*["'`]?([A-Za-z0-9_\-.:]{12,240})["'`]?/i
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
        finalUrl = relPath ? `${u.origin}${relPath}` : `${u.origin}/api/v1/products`;
      } else if ((u.pathname === "/" || !u.pathname) && relPath) {
        finalUrl = `${u.origin}${relPath}`;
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
      if (qParam) authHeader = `QUERY:${qParam[1]}`;
      else if (hParam) authHeader = hParam[1];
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
async function syncAllActiveSuppliers(env) {
  const sources = await env.DB.prepare("SELECT * FROM bot_sources WHERE active = 1").all();
  for (const s of sources.results) {
    try {
      await syncSupplierSource(env, s);
    } catch {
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

// src/db.ts
var settingsCache = null;
var productsCache = null;
var didAutoDedupe = false;
var userCache = /* @__PURE__ */ new Map();
function invalidateProductsCache() {
  productsCache = null;
}
async function getActiveProducts(env, forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && productsCache && productsCache.exp > now) {
    return productsCache.data;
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
async function getSettings(env, forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && settingsCache && settingsCache.exp > now) {
    return settingsCache.data;
  }
  const rows = await env.DB.prepare("SELECT key, value FROM bot_settings").all();
  const map = {};
  for (const r of rows.results) map[r.key] = r.value;
  settingsCache = { data: map, exp: now + 6e4 };
  return map;
}
async function setSetting(env, key, value) {
  await env.DB.prepare(
    "INSERT INTO bot_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(key, value).run();
  if (settingsCache) settingsCache.data[key] = value;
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
  const res = await env.DB.prepare(
    "UPDATE bot_users SET balance = balance - ?, updated_at = ? WHERE telegram_id = ? AND balance >= ?"
  ).bind(amount, nowSec(), telegramId, amount).run();
  userCache.delete(telegramId);
  return (res.meta?.changes ?? 0) > 0;
}
async function addBalance(env, telegramId, amount) {
  if (amount <= 0) return;
  await env.DB.prepare("UPDATE bot_users SET balance = balance + ?, updated_at = ? WHERE telegram_id = ?").bind(amount, nowSec(), telegramId).run();
  userCache.delete(telegramId);
}
async function popStockKeys(env, productId, qty, orderId) {
  const rows = await env.DB.prepare(
    "SELECT id, key_text FROM bot_stock_keys WHERE product_id = ? AND used = 0 ORDER BY id ASC LIMIT ?"
  ).bind(productId, qty).all();
  if (rows.results.length < qty) return null;
  const ids = rows.results.map((r) => r.id);
  const placeholders = ids.map(() => "?").join(",");
  await env.DB.prepare(
    `UPDATE bot_stock_keys SET used = 1, order_id = ? WHERE id IN (${placeholders})`
  ).bind(orderId, ...ids).run();
  const remaining = await env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM bot_stock_keys WHERE product_id = ? AND used = 0"
  ).bind(productId).first();
  await env.DB.prepare("UPDATE bot_products SET stock = ?, updated_at = ? WHERE id = ?").bind(remaining?.cnt ?? 0, nowSec(), productId).run();
  invalidateProductsCache();
  return rows.results.map((r) => r.key_text);
}
async function runCleanupCron(env) {
  const now = nowSec();
  await env.DB.prepare(
    "UPDATE bot_orders SET status = 'cancelled', updated_at = ? WHERE status = 'pending_payment' AND created_at < ?"
  ).bind(now, now - 1800).run();
}

// src/ai.ts
async function askAiSupport(env, userQuestion, storeName, adminUsername) {
  if (!env.AI) {
    return `AI Support \u1000\u102D\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u1010\u101A\u103A\u104B` + (adminUsername ? ` Admin @${adminUsername.replace(/^@/, "")} \u1006\u102E \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1006\u1000\u103A\u101E\u103D\u101A\u103A\u1019\u1031\u1038\u1019\u103C\u1014\u103A\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A\u104B` : "");
  }
  const products = await env.DB.prepare(
    "SELECT category, name, price, stock, warranty, delivery_type FROM bot_products WHERE active = 1 ORDER BY category, price ASC LIMIT 40"
  ).all();
  const catalogLines = products.results.length ? products.results.map(
    (p) => `- [${p.category}] ${p.name}: ${fmtMmk(p.price)} | Stock: ${p.stock} | ${p.warranty} | ${p.delivery_type === "stock" ? "Instant" : "5-15 mins"}`
  ).join("\n") : "(No products listed yet)";
  const systemPrompt = [
    `You are the helpful customer support assistant for "${storeName}", a digital products & AI subscriptions Telegram shop in Myanmar.`,
    `Reply naturally in Burmese (Myanmar language) unless the user writes in English. Keep answers short, polite, accurate, and practical (under 6 lines).`,
    `Payment methods: KBZPay, MMQR, and Wallet Balance inside this Telegram Bot.`,
    `Never invent products, prices, or policies that are not in the catalog below.`,
    adminUsername ? `For refunds or complex issues, direct the user to Admin @${adminUsername.replace(/^@/, "")} or the Live Chat button.` : "",
    `Current Catalog:
${catalogLines}`
  ].filter(Boolean).join("\n\n");
  try {
    const out = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userQuestion.slice(0, 600) }
      ],
      max_tokens: 350
    });
    const reply = out?.response?.trim();
    if (reply) return reply;
  } catch (err) {
    console.error("Workers AI error:", err);
  }
  return `AI Support \u1001\u100F\u1019\u1021\u102C\u1038\u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u1010\u101A\u103A\u104B \u1001\u100F\u1014\u1031\u1019\u103E \u1015\u103C\u1014\u103A\u1019\u1031\u1038\u1000\u103C\u100A\u1037\u103A\u1015\u102B` + (adminUsername ? ` (\u101E\u102D\u102F\u1037) Admin @${adminUsername.replace(/^@/, "")} \u1006\u102E \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1019\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A\u104B` : "\u104B");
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
        { inline_keyboard: [[{ text: "My Orders", callback_data: "orders:list:0" }]] }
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
          { inline_keyboard: [[{ text: "\u{1F6CD} \u101D\u101A\u103A\u101A\u1030\u101B\u1014\u103A", callback_data: "shop:cats", style: "primary" }]] }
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
function getOfflineNotice(settings) {
  const custom = (settings.offline_note || "").trim();
  return custom || "\u1019\u1014\u1000\u103A Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A";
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
      inline_keyboard: [[{ text: "Back", callback_data: "home:menu" }]]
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
async function showProductDetail(env, chatId, productId, editMsgId) {
  const p = (await getActiveProducts(env)).find((x) => x.id === productId);
  if (!p) {
    await sendMessage(env, chatId, "\u1024\u1015\u1005\u1039\u1005\u100A\u103A\u1038 \u1019\u101B\u103E\u102D\u1010\u1031\u102C\u1037\u1015\u102B\u104B", {
      inline_keyboard: [[{ text: "Back", callback_data: "shop:cats" }]]
    });
    return;
  }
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
  const buttons = [
    [{ text: "Buy Now", callback_data: `buy:qty:${p.id}`, style: "success" }],
    [
      { text: "Back", callback_data: `shop:cat:${encodeURIComponent(p.category)}:0` },
      { text: "Home", callback_data: "home:menu", style: "primary" }
    ]
  ];
  const photoUrl = getOfficialBrandPhotoUrl(p.name, p.category);
  if (photoUrl) {
    if (editMsgId) void deleteMessage(env, chatId, editMsgId);
    const sent = await sendPhoto(env, chatId, photoUrl, text, { inline_keyboard: buttons });
    if (sent.ok) return;
  }
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, { inline_keyboard: buttons });
  else await sendMessage(env, chatId, text, { inline_keyboard: buttons });
}
async function showQuantityPicker(env, chatId, productId, editMsgId) {
  const p = await env.DB.prepare("SELECT * FROM bot_products WHERE id = ? AND active = 1").bind(productId).first();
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
        { text: "1", callback_data: `buy:pay:${p.id}:1:` },
        { text: "2", callback_data: `buy:pay:${p.id}:2:` },
        { text: "3", callback_data: `buy:pay:${p.id}:3:` },
        { text: "5", callback_data: `buy:pay:${p.id}:5:` }
      ],
      [{ text: "Back", callback_data: `shop:prod:${p.id}` }]
    ]
  };
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, kb);
  else await sendMessage(env, chatId, text, kb);
}
async function showPaymentChoice(env, user, productId, qty, couponCode, editMsgId) {
  if (user.state) await setUserState(env, user.telegram_id, null);
  const p = await env.DB.prepare("SELECT * FROM bot_products WHERE id = ? AND active = 1").bind(productId).first();
  if (!p || p.stock < qty) {
    await sendMessage(env, user.telegram_id, `Stock \u1019\u101C\u102F\u1036\u101C\u1031\u102C\u1000\u103A\u1015\u102B (\u101C\u1000\u103A\u1000\u103B\u1014\u103A: ${p?.stock ?? 0})\u104B`);
    return;
  }
  let discount = 0;
  let appliedCode = "";
  if (couponCode) {
    const cp = await env.DB.prepare(
      "SELECT * FROM bot_coupons WHERE UPPER(code) = ? AND active = 1 AND used_count < max_uses"
    ).bind(couponCode.toUpperCase()).first();
    if (cp) {
      discount = Math.min(cp.discount_mmk, p.price * qty);
      appliedCode = cp.code;
    }
  }
  const total = Math.max(0, p.price * qty - discount);
  const text = `<b>Checkout</b>
Product: ${escHtml(p.name)}
Quantity: ${qty}
` + (discount > 0 ? `Coupon (${escHtml(appliedCode)}): -${fmtMmk(discount)}
` : "") + `Total: <b>${fmtMmk(total)}</b>
Wallet: ${fmtMmk(user.balance)}

\u1004\u103D\u1031\u1001\u103B\u1031\u1014\u100A\u103A\u1038 \u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1015\u102B`;
  const settings = await getSettings(env);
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
  const payRows = [
    directRow,
    [
      {
        text: `Pay From Balance (${fmtMmk(user.balance)})`,
        callback_data: `buy:go:${p.id}:${qty}:wallet:${appliedCode}`,
        style: "success"
      }
    ],
    appliedCode ? [] : [{ text: "Apply Coupon", callback_data: `buy:cpn:${p.id}:${qty}` }],
    [{ text: "Back", callback_data: `shop:prod:${p.id}` }]
  ];
  const kb = { inline_keyboard: payRows.filter((r) => r.length > 0) };
  if (editMsgId) await editMessageText(env, user.telegram_id, editMsgId, text, kb);
  else await sendMessage(env, user.telegram_id, text, kb);
}
async function createOrderAndCheckout(env, user, productId, qty, method, couponCode) {
  if (method === "kpay" || method === "mmqr") {
    const paySettings = await getSettings(env);
    if (method === "kpay" && !isKpayEnabled(paySettings)) {
      await sendMessage(env, user.telegram_id, "KBZPay \u1004\u103D\u1031\u1001\u103B\u1031\u1019\u103E\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B \u1010\u1001\u103C\u102C\u1038\u1004\u103D\u1031\u1001\u103B\u1031\u1014\u100A\u103A\u1038 \u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1015\u1031\u1038\u1015\u102B\u104B");
      return;
    }
    if (method === "mmqr" && !isMmqrEnabled(paySettings)) {
      await sendMessage(env, user.telegram_id, "MMQR \u1004\u103D\u1031\u1001\u103B\u1031\u1019\u103E\u102F \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B \u1010\u1001\u103C\u102C\u1038\u1004\u103D\u1031\u1001\u103B\u1031\u1014\u100A\u103A\u1038 \u101B\u103D\u1031\u1038\u1001\u103B\u101A\u103A\u1015\u1031\u1038\u1015\u102B\u104B");
      return;
    }
  }
  const p = await env.DB.prepare("SELECT * FROM bot_products WHERE id = ? AND active = 1").bind(productId).first();
  if (!p || p.stock < qty) {
    await sendMessage(env, user.telegram_id, "Stock \u1019\u101C\u102F\u1036\u101C\u1031\u102C\u1000\u103A\u1010\u1031\u102C\u1037\u1015\u102B\u104B");
    return;
  }
  let discount = 0;
  let validCoupon = null;
  if (couponCode) {
    const cp = await env.DB.prepare(
      "SELECT * FROM bot_coupons WHERE UPPER(code) = ? AND active = 1 AND used_count < max_uses"
    ).bind(couponCode.toUpperCase()).first();
    if (cp) {
      discount = Math.min(cp.discount_mmk, p.price * qty);
      validCoupon = cp.code;
    }
  }
  const total = Math.max(0, p.price * qty - discount);
  const costTotal = p.cost_mmk * qty;
  const orderNo = genCode("ORD");
  const now = nowSec();
  if (method === "wallet") {
    const ok = await atomicDeductBalance(env, user.telegram_id, total);
    if (!ok) {
      await sendMessage(
        env,
        user.telegram_id,
        `Wallet Balance \u1019\u101C\u102F\u1036\u101C\u1031\u102C\u1000\u103A\u1015\u102B\u104B
\u101C\u102D\u102F\u1021\u1015\u103A\u1004\u103D\u1031: <b>${fmtMmk(total)}</b> | \u101C\u1000\u103A\u1000\u103B\u1014\u103A: <b>${fmtMmk(user.balance)}</b>`,
        {
          inline_keyboard: [
            [{ text: "Top Up Wallet", callback_data: "wallet:home", style: "success" }],
            [{ text: "Back", callback_data: `buy:pay:${p.id}:${qty}:${couponCode}` }]
          ]
        }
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
    const settings2 = await getSettings(env);
    const deliveryTail = isAdminOffline(settings2) ? escHtml(getOfflineNotice(settings2)) : `Admin \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038 \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A`;
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u2705 \u1004\u103D\u1031\u1015\u1031\u1038\u1001\u103B\u1031\u1019\u103E\u102F \u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u1015\u103C\u102E (Order Confirmed)</b> \u2014 ${deliveryTail}

Order: <code>${orderNo}</code>
Product: ${escHtml(p.name)} x${qty}
Paid: <b>${fmtMmk(total)}</b>`,
      { inline_keyboard: [[{ text: "My Orders", callback_data: "orders:list:0" }]] }
    );
    await notifyAdminNewOrder(env, orderId2);
    return;
  }
  if (validCoupon) {
    await env.DB.prepare("UPDATE bot_coupons SET used_count = used_count + 1 WHERE code = ?").bind(validCoupon).run();
  }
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
    method,
    now,
    now
  ).run();
  const orderId = Number(res.meta?.last_row_id);
  const kb = {
    inline_keyboard: [[{ text: "Cancel Order", callback_data: `ord:cancel:${orderId}`, style: "danger" }]]
  };
  if (method === "mmqr" && isMmPayConfigured(env)) {
    const mm = await createMmPayQr(env, {
      orderId: orderNo,
      amount: total,
      callbackUrl: getMmPayCallbackUrl(),
      customMessage: `${p.name} x${qty}`.slice(0, 120),
      items: [{ name: p.name.slice(0, 80), amount: p.price, quantity: qty }]
    });
    if (mm.ok && mm.qrImageUrl) {
      await setUserState(env, user.telegram_id, null);
      const autoCaption = `<b>Order: <code>${orderNo}</code></b>${mm.isSandbox ? " [SANDBOX]" : ""}
Product: ${escHtml(p.name)} x${qty}
Amount: <b>${fmtMmk(total)}</b>
Timer: <b>15 mins</b>

MMQR \u1000\u102D\u102F Scan \u1016\u1010\u103A\u1015\u103C\u102E\u1038 \u1004\u103D\u1031\u1001\u103B\u1031\u1015\u102B (\u1015\u102F\u1036\u1000\u102D\u102F\u1014\u103E\u102D\u1015\u103A\u104D Save / Download QR \u101C\u102F\u1015\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A)\u104B
\u1004\u103D\u1031\u101D\u1004\u103A\u1015\u103C\u102E\u1038\u1010\u102C\u1014\u1032\u1037 Auto \u1021\u1010\u100A\u103A\u1015\u103C\u102F\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A (\u1015\u103C\u1031\u1005\u102C\u1015\u102D\u102F\u1037\u1005\u101B\u102C \u1019\u101C\u102D\u102F\u1015\u102B)\u104B

<i>Payment powered by myanmyanpay</i>`;
      const sent = await sendPhoto(env, user.telegram_id, mm.qrImageUrl, autoCaption, kb);
      if (sent.ok) return;
    }
  }
  const [settings] = await Promise.all([
    getSettings(env),
    setUserState(env, user.telegram_id, { action: "await_order_slip", orderId })
  ]);
  const qrFileId = method === "mmqr" ? settings.mmqr_file_id : settings.kpay_qr_file_id;
  const accName = method === "mmqr" ? settings.mmqr_name : settings.kpay_name;
  const phone = settings.kpay_phone || "09xxxxxxxxx";
  const caption = `<b>Order: <code>${orderNo}</code></b>
Product: ${escHtml(p.name)}
Quantity: ${qty}
Amount to send: <b><code>${total}</code> MMK</b>

Method: ${method === "mmqr" ? "MMQR" : "KBZPay"}
Name: ${escHtml(accName || "Set via /admin")}
` + (method === "kpay" ? `Phone: <code>${escHtml(phone)}</code>
` : "") + `
\u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1015\u103C\u102E\u1038\u1015\u102B\u1000 \u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1014\u103E\u1004\u1037\u103A \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B`;
  if (qrFileId) {
    await sendPhoto(env, user.telegram_id, qrFileId, caption, kb);
  } else {
    await sendMessage(env, user.telegram_id, caption, kb);
  }
}
async function notifyAdminNewOrder(env, orderId) {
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
  const methodLabel = order.payment_method === "wallet" ? "Wallet (Paid)" : order.payment_method === "mmqr" ? "MMQR" : "KBZPay";
  const caption = `<b>New Order: ${escHtml(order.order_no)}</b>
Customer: ${uname} (<code>${order.telegram_id}</code>)
Product: <b>${escHtml(order.product_name)}</b> x${order.quantity}
Supplier: <b>${supplierLabel}</b>
Total: <b>${fmtMmk(order.total_amount)}</b> (${methodLabel})
Cost: ${fmtMmk(order.cost_total)} \xB7 Profit: <b>+${fmtMmk(profit)}</b>` + (order.txn_ref ? `
Ref: <code>${escHtml(order.txn_ref)}</code>` : "");
  const kb = {
    inline_keyboard: [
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
  buttons.push([{ text: "Home", callback_data: "home:menu", style: "primary" }]);
  const text = `<b>My Orders</b>

\u1021\u101E\u1031\u1038\u1005\u102D\u1010\u103A\u1000\u103C\u100A\u1037\u103A\u101B\u1014\u103A Order \u1000\u102D\u102F \u1014\u103E\u102D\u1015\u103A\u1015\u102B`;
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, { inline_keyboard: buttons });
  else await sendMessage(env, chatId, text, { inline_keyboard: buttons });
}
async function showOrderDetail(env, chatId, orderId, editMsgId) {
  const o = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ? AND telegram_id = ?").bind(orderId, chatId).first();
  if (!o) return;
  const prod = await env.DB.prepare("SELECT warranty, usage_guide FROM bot_products WHERE id = ?").bind(o.product_id).first();
  let text = `<b>${escHtml(o.order_no)}</b>
Product: ${escHtml(o.product_name)} x${o.quantity}
Total: <b>${fmtMmk(o.total_amount)}</b>
Status: <b>${escHtml(o.status.toUpperCase())}</b>`;
  if (o.delivered_key) {
    text += `

<b>Account / Key:</b>
<code>${escHtml(o.delivered_key)}</code>`;
    if (prod?.warranty) text += `

Warranty: ${escHtml(prod.warranty)}`;
    if (prod?.usage_guide) text += `

<b>\u1021\u101E\u102F\u1036\u1038\u1015\u103C\u102F\u1014\u100A\u103A\u1038:</b>
${escHtml(prod.usage_guide)}`;
  } else if (o.reject_reason) {
    text += `

Reason: ${escHtml(o.reject_reason)}`;
  } else if (o.status === "pending_review" || o.status === "approved") {
    const settings = await getSettings(env);
    text += isAdminOffline(settings) ? `

\u{1F319} ${escHtml(getOfflineNotice(settings))}` : `

\u23F3 Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038 \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B`;
  }
  const kbRows = [];
  if (o.status === "delivered") {
    kbRows.push([
      { text: "\u{1F6E0} Warranty / \u1015\u103C\u103F\u1014\u102C\u1010\u1004\u103A\u101B\u1014\u103A", callback_data: `wty:start:${o.id}`, style: "danger" }
    ]);
  }
  kbRows.push([{ text: "Back to Orders", callback_data: "orders:list:0", style: "primary" }]);
  kbRows.push([{ text: "Home", callback_data: "home:menu", style: "primary" }]);
  const kb = { inline_keyboard: kbRows };
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, kb);
  else await sendMessage(env, chatId, text, kb);
}
async function showWalletHome(env, user, editMsgId) {
  const settings = await getSettings(env);
  const mmqrOn = isMmqrEnabled(settings);
  const kpayOn = isKpayEnabled(settings);
  const topupRow = [];
  if (mmqrOn) topupRow.push({ text: "Top Up (MMQR)", callback_data: "wallet:topup:mmqr", style: "success" });
  if (kpayOn) topupRow.push({ text: "Top Up (KBZPay)", callback_data: "wallet:topup:kpay", style: "primary" });
  const text = `<b>Wallet</b>
ID: <code>${user.telegram_id}</code>
Balance: <b>${fmtMmk(user.balance)}</b>` + (!topupRow.length ? `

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
  if (data.startsWith("shop:prod:")) {
    const pid = Number(data.split(":")[2]);
    await showProductDetail(env, user.telegram_id, pid, msgId);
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
  if (data.startsWith("buy:cpn:")) {
    const parts = data.split(":");
    const pid = Number(parts[2]);
    const qty = Math.max(1, Number(parts[3] || 1));
    await setUserState(env, user.telegram_id, { action: "await_coupon", productId: pid, qty });
    await sendMessage(env, user.telegram_id, "Coupon Code \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:", {
      inline_keyboard: [[{ text: "Skip", callback_data: `buy:pay:${pid}:${qty}:` }]]
    });
    return true;
  }
  if (data.startsWith("buy:go:")) {
    const parts = data.split(":");
    const pid = Number(parts[2]);
    const qty = Math.max(1, Number(parts[3] || 1));
    const method = parts[4] || "kpay";
    const cpn = parts[5] || "";
    await createOrderAndCheckout(env, user, pid, qty, method, cpn);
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
    if (ord && ord.payment_method === "mmqr" && isMmPayConfigured(env)) {
      await cancelMmPayOrder(env, ord.order_no);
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
  if (data.startsWith("orders:view:")) {
    const oid = Number(data.split(":")[2]);
    await showOrderDetail(env, user.telegram_id, oid, msgId);
    return true;
  }
  if (data === "wallet:home") {
    await showWalletHome(env, user, msgId);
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
  if (data === "sup:ai") {
    if (settings.ai_enabled === "0") {
      await sendMessage(env, user.telegram_id, "AI Support \u101A\u102C\u101A\u102E\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1015\u102B\u101E\u100A\u103A\u104B Admin \u1006\u102E \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1019\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B");
      return true;
    }
    await setUserState(env, user.telegram_id, { action: "ai_chat" });
    await sendMessage(
      env,
      user.telegram_id,
      "<b>\u1021\u1000\u1030\u1021\u100A\u102E / FAQ</b>\n\u1008\u1031\u1038\u1014\u103E\u102F\u1014\u103A\u1038\u1014\u1032\u1037 \u1015\u1005\u1039\u1005\u100A\u103A\u1038\u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038 \u1019\u1031\u1038\u1001\u103B\u1004\u103A\u1010\u102C \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:",
      {
        inline_keyboard: [
          [{ text: "\u{1F4AC} Support", callback_data: "sup:live", style: "success" }],
          [{ text: "Home", callback_data: "home:menu", style: "primary" }]
        ]
      }
    );
    return true;
  }
  if (data === "sup:live") {
    await setUserState(env, user.telegram_id, { action: "live_chat" });
    const adminUname = (settings.admin_username || "").replace(/^@/, "");
    const kb = {
      inline_keyboard: [
        ...adminUname ? [[{ text: `@${adminUname}`, url: `https://t.me/${adminUname}` }]] : [],
        [{ text: "Home", callback_data: "home:menu", style: "primary" }]
      ]
    };
    await sendMessage(
      env,
      user.telegram_id,
      "<b>Admin Live Chat</b>\n\u1019\u1031\u1038\u1001\u103B\u1004\u103A\u1010\u1032\u1037\u1005\u102C \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1015\u102F\u1036 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:",
      kb
    );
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
    await setUserState(env, user.telegram_id, { action: "warranty_account", orderId: ord.id });
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u{1F6E0} Warranty Claim (1/3)</b>
Order: <code>${escHtml(ord.order_no)}</code>
Product: <b>${escHtml(ord.product_name)}</b>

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
      const adminKb = {
        inline_keyboard: [
          [{ text: "\u{1F501} Replace (\u1021\u101E\u1005\u103A\u1015\u103C\u1014\u103A\u1015\u1031\u1038)", callback_data: `adm:wty:rep:${ord.id}`, style: "success" }],
          [
            { text: "\u{1F4B8} Refund Wallet", callback_data: `adm:wty:ref:${ord.id}`, style: "primary" },
            { text: "\u274C Reject Claim", callback_data: `adm:wty:rej:${ord.id}`, style: "danger" }
          ]
        ]
      };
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
        inline_keyboard: [[{ text: "Home", callback_data: "home:menu", style: "primary" }]]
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
  const kb = {
    inline_keyboard: [[{ text: "Cancel", callback_data: "home:menu", style: "danger" }]]
  };
  if (qrFileId) await sendPhoto(env, user.telegram_id, qrFileId, caption, kb);
  else await sendMessage(env, user.telegram_id, caption, kb);
}
async function handleCustomerStateMessage(env, msg, user, state, settings) {
  const text = (msg.text || msg.caption || "").trim();
  const photoId = msg.photo?.length ? msg.photo[msg.photo.length - 1].file_id : void 0;
  if (state.action === "await_qty") {
    const qty = Number(text.replace(/[^0-9]/g, ""));
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      await sendMessage(env, user.telegram_id, "1 \u1019\u103E 100 \u1021\u1010\u103D\u1004\u103A\u1038 \u1014\u1036\u1015\u102B\u1010\u103A\u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B\u104B");
      return true;
    }
    await showPaymentChoice(env, user, state.productId, qty, "");
    return true;
  }
  if (state.action === "await_coupon") {
    await showPaymentChoice(env, user, state.productId, state.qty, text.toUpperCase());
    return true;
  }
  if (state.action === "await_search") {
    await setUserState(env, user.telegram_id, null);
    await handleSearchQuery(env, user.telegram_id, text);
    return true;
  }
  if (state.action === "await_order_slip") {
    const slipFileId = photoId || state.slipFileId;
    const refMatch = text.match(/[A-Za-z0-9]{4,24}/);
    const txnRef = refMatch ? refMatch[0].toUpperCase() : "";
    if (photoId && !txnRef) {
      await setUserState(env, user.telegram_id, {
        action: "await_order_slip",
        orderId: state.orderId,
        slipFileId: photoId
      });
      await sendMessage(env, user.telegram_id, "\u1015\u103C\u1031\u1005\u102C\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 (Transaction ID) \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:");
      return true;
    }
    if (!txnRef) {
      await sendMessage(env, user.telegram_id, "\u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1014\u103E\u1004\u1037\u103A \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B");
      return true;
    }
    if (await isDuplicateTxnRef(env, txnRef)) {
      await sendMessage(
        env,
        user.telegram_id,
        `Ref <code>${escHtml(txnRef)}</code> \u1000\u102D\u102F \u1021\u101B\u1004\u103A\u1000 \u101E\u102F\u1036\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B \u1004\u103D\u1031\u101C\u103D\u103E\u1032\u1021\u101E\u1005\u103A\u104F \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 \u1015\u103C\u1014\u103A\u1015\u102D\u102F\u1037\u1015\u102B\u104B`
      );
      return true;
    }
    await env.DB.prepare(
      "UPDATE bot_orders SET slip_file_id = COALESCE(?, slip_file_id), txn_ref = ?, status = 'pending_review', updated_at = ? WHERE id = ? AND telegram_id = ?"
    ).bind(slipFileId ?? null, txnRef, nowSec(), state.orderId, user.telegram_id).run();
    await setUserState(env, user.telegram_id, null);
    const orderTail = isAdminOffline(settings) ? escHtml(getOfflineNotice(settings)) : `Admin \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u103C\u102E\u1038 \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A`;
    await sendMessage(
      env,
      user.telegram_id,
      `<b>\u2705 \u1004\u103D\u1031\u1015\u1031\u1038\u1001\u103B\u1031\u1019\u103E\u102F \u1021\u1031\u102C\u1004\u103A\u1019\u103C\u1004\u103A\u1015\u102B\u1015\u103C\u102E (Order Confirmed)</b> \u2014 ${orderTail}

Ref: <code>${escHtml(txnRef)}</code>`,
      { inline_keyboard: [[{ text: "My Orders", callback_data: "orders:list:0" }]] }
    );
    await notifyAdminNewOrder(env, state.orderId);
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
    const slipFileId = photoId || state.slipFileId;
    const refMatch = text.match(/[A-Za-z0-9]{4,24}/);
    const txnRef = refMatch ? refMatch[0].toUpperCase() : "";
    if (photoId && !txnRef) {
      await setUserState(env, user.telegram_id, { ...state, slipFileId: photoId });
      await sendMessage(env, user.telegram_id, "\u1015\u103C\u1031\u1005\u102C\u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 (Transaction ID) \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:");
      return true;
    }
    if (!txnRef) {
      await sendMessage(env, user.telegram_id, "\u1015\u103C\u1031\u1005\u102C\u1015\u102F\u1036 \u1014\u103E\u1004\u1037\u103A \u1014\u1031\u102C\u1000\u103A\u1006\u102F\u1036\u1038 \u1046 \u101C\u102F\u1036\u1038 \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B\u104B");
      return true;
    }
    if (await isDuplicateTxnRef(env, txnRef)) {
      await sendMessage(env, user.telegram_id, `Ref <code>${escHtml(txnRef)}</code> \u1000\u102D\u102F \u101E\u102F\u1036\u1038\u1015\u103C\u102E\u1038\u101E\u102C\u1038\u1016\u103C\u1005\u103A\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B`);
      return true;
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
      state.amount,
      state.method,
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
Amount: <b>${fmtMmk(state.amount)}</b>

${topupNote}`
    );
    const adminId = (env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim();
    if (adminId) {
      const uname = user.username ? `@${escHtml(user.username)}` : `ID ${user.telegram_id}`;
      const caption = `<b>Top-Up: ${topupNo}</b>
Customer: ${uname} (<code>${user.telegram_id}</code>)
Amount: <b>${fmtMmk(state.amount)}</b> (${state.method.toUpperCase()})
Ref: <code>${escHtml(txnRef)}</code>`;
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
    return true;
  }
  if (state.action === "ai_chat") {
    const answer = await askAiSupport(
      env,
      text || "Hello",
      settings.store_name || "TM-Tech Store",
      settings.admin_username || ""
    );
    await sendMessage(env, user.telegram_id, escHtml(answer), {
      inline_keyboard: [
        [{ text: "\u{1F4AC} Support", callback_data: "sup:live", style: "success" }],
        [{ text: "Home", callback_data: "home:menu", style: "primary" }]
      ]
    });
    return true;
  }
  if (state.action === "live_chat") {
    const adminId = (env.ADMIN_TELEGRAM_ID || "").split(",")[0]?.trim();
    if (adminId) {
      const uname = user.username ? `@${escHtml(user.username)}` : escHtml(user.first_name || "Customer");
      const header = `<b>Support \xB7 ${uname}</b> (<code>${user.telegram_id}</code>)${text ? `

${escHtml(text)}` : ""}

<i>\u21A9\uFE0F Swipe-Reply \u101C\u102F\u1015\u103A\u1015\u103C\u102E\u1038 \u1015\u103C\u1014\u103A\u1016\u103C\u1031\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u1010\u101A\u103A</i>`;
      const sent = photoId ? await sendPhoto(env, adminId, photoId, header) : await sendMessage(env, adminId, header);
      if (sent.messageId) {
        await env.DB.prepare(
          "INSERT OR REPLACE INTO bot_support_messages (telegram_id, admin_msg_id, created_at) VALUES (?, ?, ?)"
        ).bind(user.telegram_id, sent.messageId, nowSec()).run();
      }
    }
    const supNote = isAdminOffline(settings) ? `Admin \u1006\u102E \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B

\u{1F319} ${escHtml(getOfflineNotice(settings))}` : `Admin \u1006\u102E \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038 \u1015\u103C\u1014\u103A\u1016\u103C\u1031\u1015\u1031\u1038\u1015\u102B\u1019\u100A\u103A\u104B`;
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
    const preview = `<b>\u{1F6E0} Warranty Claim \u1005\u1005\u103A\u1006\u1031\u1038\u1015\u102B (\u1021\u1005\u102F\u1036\u1021\u101C\u1004\u103A)</b>
Order: <code>${escHtml(ord?.order_no || String(state.orderId))}</code>
Product: <b>${escHtml(ord?.product_name || "")}</b>

<b>1) Account \u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A:</b>
<code>${escHtml(state.accountInfo.slice(0, 280))}</code>

<b>2) Error Screenshot:</b> \u2705 \u1015\u1030\u1038\u1010\u103D\u1032\u1015\u103C\u102E\u1038
<b>3) Error \u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u1021\u101B\u102C:</b>
${escHtml(text.slice(0, 280))}

\u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A \u1019\u103E\u1014\u103A\u1000\u1014\u103A\u1015\u102B\u1000 <b>Submit</b> \u1014\u103E\u102D\u1015\u103A\u1015\u103C\u102E\u1038 Admin \u1006\u102E \u1015\u102D\u102F\u1037\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B`;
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
async function showAdminHome(env, chatId, editMsgId) {
  const [pendingOrders, pendingTopups, settings] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_orders WHERE status = 'pending_review'").first(),
    env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_topups WHERE status = 'pending_review'").first(),
    getSettings(env),
    setUserState(env, chatId, null)
  ]);
  const po = pendingOrders?.cnt ?? 0;
  const pt = pendingTopups?.cnt ?? 0;
  const isOnline = settings.admin_online !== "0";
  const kpayOn = settings.kpay_enabled !== void 0 ? settings.kpay_enabled !== "0" : isOnline;
  const mmqrOn = settings.mmqr_enabled !== void 0 ? settings.mmqr_enabled !== "0" : !isOnline;
  const text = `<b>Admin Panel</b>
Status: <b>${isOnline ? "\u{1F7E2} Online" : "\u{1F319} Offline"}</b>
KBZPay: <b>${kpayOn ? "ON" : "OFF"}</b> \xB7 MMQR: <b>${mmqrOn ? "ON" : "OFF"}</b>
Pending Orders: <b>${po}</b> \xB7 Top-Ups: <b>${pt}</b>`;
  const kb = {
    inline_keyboard: [
      [
        {
          text: isOnline ? "\u{1F7E2} Admin: Online (\u1015\u102D\u1010\u103A\u101B\u1014\u103A\u1014\u103E\u102D\u1015\u103A)" : "\u{1F319} Admin: Offline (\u1016\u103D\u1004\u1037\u103A\u101B\u1014\u103A\u1014\u103E\u102D\u1015\u103A)",
          callback_data: "adm:tog:online",
          style: isOnline ? "success" : "danger"
        }
      ],
      [
        { text: `Orders (${po})`, callback_data: "adm:orders", style: po > 0 ? "success" : "primary" },
        { text: "Stats", callback_data: "adm:stats", style: "primary" }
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
        { text: "Coupons", callback_data: "adm:coupons", style: "primary" }
      ],
      [
        { text: "Broadcast", callback_data: "adm:broadcast", style: "primary" },
        { text: "Settings", callback_data: "adm:settings", style: "primary" }
      ],
      [{ text: "Shop Menu", callback_data: "home:menu", style: "primary" }]
    ]
  };
  if (editMsgId) await editMessageText(env, chatId, editMsgId, text, kb);
  else await sendMessage(env, chatId, text, kb);
}
async function deliverOrderToCustomer(env, order, keyText, adminChatId) {
  const now = nowSec();
  const [prod] = await Promise.all([
    env.DB.prepare("SELECT * FROM bot_products WHERE id = ?").bind(order.product_id).first(),
    env.DB.prepare(
      "UPDATE bot_orders SET status = 'delivered', delivered_key = ?, updated_at = ? WHERE id = ?"
    ).bind(keyText, now, order.id).run()
  ]);
  if (prod && prod.delivery_type !== "stock") {
    await env.DB.prepare(
      "UPDATE bot_products SET stock = MAX(0, stock - ?), updated_at = ? WHERE id = ?"
    ).bind(order.quantity, now, prod.id).run();
  }
  let customerMsg = `<b>Order Delivered</b>
Order: <code>${escHtml(order.order_no)}</code>
Product: ${escHtml(order.product_name)} x${order.quantity}

<b>Account / Key:</b>
<code>${escHtml(keyText)}</code>`;
  if (prod?.warranty) customerMsg += `

Warranty: ${escHtml(prod.warranty)}`;
  if (prod?.description) customerMsg += `

${escHtml(prod.description)}`;
  if (prod?.usage_guide) customerMsg += `

<b>\u1021\u101E\u102F\u1036\u1038\u1015\u103C\u102F\u1014\u100A\u103A\u1038:</b>
${escHtml(prod.usage_guide)}`;
  await Promise.all([
    sendMessage(env, order.telegram_id, customerMsg, {
      inline_keyboard: [
        [{ text: "My Orders", callback_data: "orders:list:0" }],
        [{ text: "Shop", callback_data: "shop:cats" }]
      ]
    }),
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
    await sendMessage(env, adminId, `Reply \u1015\u102D\u102F\u1037\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E (<code>${sup.telegram_id}</code>)`);
    return true;
  }
  return false;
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
  if (data === "adm:orders") {
    const rows = await env.DB.prepare(
      "SELECT * FROM bot_orders WHERE status = 'pending_review' ORDER BY created_at ASC LIMIT 10"
    ).all();
    if (!rows.results.length) {
      await editMessageText(env, admin.telegram_id, msgId, "Pending Order \u1019\u101B\u103E\u102D\u1015\u102B\u104B", {
        inline_keyboard: [[{ text: "Back", callback_data: "adm:home", style: "primary" }]]
      });
      return true;
    }
    const buttons = rows.results.map((o) => [
      {
        text: `${o.order_no} \xB7 ${o.product_name.slice(0, 18)} (${Math.round(o.total_amount).toLocaleString("en-US")} Ks)`,
        callback_data: `adm:ord:ok:${o.id}`
      },
      { text: "Reject", callback_data: `adm:ord:no:${o.id}`, style: "danger" }
    ]);
    buttons.push([{ text: "Back", callback_data: "adm:home", style: "primary" }]);
    await editMessageText(
      env,
      admin.telegram_id,
      msgId,
      `<b>Pending Orders (${rows.results.length})</b>`,
      { inline_keyboard: buttons }
    );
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
    await Promise.all([
      env.DB.prepare("UPDATE bot_orders SET status = 'approved', updated_at = ? WHERE id = ?").bind(nowSec(), order.id).run(),
      setUserState(env, admin.telegram_id, { action: "admin_deliver_key", orderId: order.id })
    ]);
    await sendMessage(
      env,
      admin.telegram_id,
      `<b>${escHtml(order.order_no)}</b> \xB7 ${escHtml(order.product_name)} x${order.quantity}

Account / Key \u1000\u102D\u102F Paste \u1015\u102D\u102F\u1037\u1015\u1031\u1038\u1015\u102B:`,
      { inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]] }
    );
    return true;
  }
  if (data.startsWith("adm:ord:no:")) {
    const oid = Number(data.split(":")[3]);
    await setUserState(env, admin.telegram_id, { action: "admin_reject_order", orderId: oid });
    await sendMessage(env, admin.telegram_id, "Reject Reason \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:", {
      inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]]
    });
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
        { inline_keyboard: [[{ text: "Shop", callback_data: "shop:cats" }]] }
      ),
      sendMessage(env, admin.telegram_id, `Approved: ${top.topup_no} (+${fmtMmk(top.amount)})`)
    ]);
    return true;
  }
  if (data.startsWith("adm:top:no:")) {
    const tid = Number(data.split(":")[3]);
    await setUserState(env, admin.telegram_id, { action: "admin_reject_topup", topupId: tid });
    await sendMessage(env, admin.telegram_id, "Top-Up Reject Reason \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:");
    return true;
  }
  if (data === "adm:stats") {
    const now = nowSec();
    const [today, month, users, prods] = await Promise.all([
      env.DB.prepare(
        "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount),0) AS rev, COALESCE(SUM(total_amount - cost_total),0) AS prof FROM bot_orders WHERE status = 'delivered' AND created_at >= ?"
      ).bind(now - 86400).first(),
      env.DB.prepare(
        "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount),0) AS rev, COALESCE(SUM(total_amount - cost_total),0) AS prof FROM bot_orders WHERE status = 'delivered' AND created_at >= ?"
      ).bind(now - 30 * 86400).first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_users").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM bot_products WHERE active = 1").first()
    ]);
    const text = `<b>Store Stats</b>
Users: <b>${users?.cnt ?? 0}</b> \xB7 Products: <b>${prods?.cnt ?? 0}</b>

<b>24H:</b> ${today?.cnt ?? 0} orders \xB7 ${fmtMmk(today?.rev ?? 0)}
Profit: <b>${fmtMmk(today?.prof ?? 0)}</b>

<b>30D:</b> ${month?.cnt ?? 0} orders \xB7 ${fmtMmk(month?.rev ?? 0)}
Profit: <b>${fmtMmk(month?.prof ?? 0)}</b>`;
    await editMessageText(env, admin.telegram_id, msgId, text, {
      inline_keyboard: [[{ text: "Back", callback_data: "adm:home", style: "primary" }]]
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
  if (data === "adm:settings") {
    const aiOn = settings.ai_enabled !== "0";
    const isOnline = settings.admin_online !== "0";
    const offlineMsg = settings.offline_note || "\u1019\u1014\u1000\u103A Admin Online \u1016\u103C\u1005\u103A\u1001\u103B\u102D\u1014\u103A \u1021\u1019\u103C\u1014\u103A\u1006\u102F\u1036\u1038\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u1015\u102B\u1019\u101A\u103A \u1040\u101A\u103A\u101A\u1030\u1021\u102C\u1038\u1015\u1031\u1038\u1019\u103E\u102F\u1021\u1010\u103D\u1000\u103A \u1000\u103B\u1031\u1038\u1007\u1030\u1038\u1010\u1004\u103A\u1015\u102B\u1010\u101A\u103A";
    const text = `<b>Bot Settings</b>
Store: ${escHtml(settings.store_name)}
Admin: ${escHtml(settings.admin_username || "-")}
Status: ${isOnline ? "\u{1F7E2} Online" : "\u{1F319} Offline"}
Offline Note: <i>${escHtml(offlineMsg)}</i>
Channel: ${escHtml(settings.force_channel || "OFF")}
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
          { text: isOnline ? "\u{1F7E2} Status: Online" : "\u{1F319} Status: Offline", callback_data: "adm:tog:online", style: isOnline ? "success" : "danger" },
          { text: aiOn ? "AI: ON" : "AI: OFF", callback_data: "adm:tog:ai" }
        ],
        [{ text: "Back", callback_data: "adm:home", style: "primary" }]
      ]
    });
    return true;
  }
  if (data === "adm:tog:online") {
    const nextOnline = settings.admin_online === "0";
    await Promise.all([
      setSetting(env, "admin_online", nextOnline ? "1" : "0"),
      setSetting(env, "kpay_enabled", nextOnline ? "1" : "0"),
      setSetting(env, "mmqr_enabled", nextOnline ? "0" : "1")
    ]);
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
  if (data === "adm:coupons") {
    const rows = await env.DB.prepare("SELECT * FROM bot_coupons ORDER BY created_at DESC LIMIT 10").all();
    const buttons = rows.results.map((c) => [
      { text: `${c.code} (-${Math.round(c.discount_mmk).toLocaleString("en-US")} Ks \xB7 ${c.used_count}/${c.max_uses})`, callback_data: `adm:cpn:del:${c.code}` }
    ]);
    buttons.push([{ text: "+ Add Coupon", callback_data: "adm:cpn:add", style: "success" }]);
    buttons.push([{ text: "Back", callback_data: "adm:home", style: "primary" }]);
    await editMessageText(env, admin.telegram_id, msgId, "<b>Coupons</b> (Tap to delete)", {
      inline_keyboard: buttons
    });
    return true;
  }
  if (data === "adm:cpn:add") {
    await setUserState(env, admin.telegram_id, { action: "admin_add_coupon" });
    await sendMessage(env, admin.telegram_id, "Format: <code>CODE DISCOUNT MAX_USES</code>\n\u1025\u1015\u1019\u102C: <code>TM2000 2000 50</code>");
    return true;
  }
  if (data.startsWith("adm:cpn:del:")) {
    const code = data.split(":")[3];
    await env.DB.prepare("DELETE FROM bot_coupons WHERE code = ?").bind(code).run();
    invalidateProductsCache();
    await showAdminHome(env, admin.telegram_id, msgId);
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
      addBalance(env, ord.telegram_id, ord.total_amount)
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
    await setUserState(env, admin.telegram_id, { action: "admin_warranty_reject", orderId: oid });
    await sendMessage(env, admin.telegram_id, "Warranty Claim \u1004\u103C\u1004\u103A\u1038\u1015\u101A\u103A\u101B\u1010\u1032\u1037 \u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u1021\u101B\u1004\u103A\u1038 \u101B\u102D\u102F\u1000\u103A\u1015\u102D\u102F\u1037\u1015\u102B:", {
      inline_keyboard: [[{ text: "Cancel", callback_data: "adm:home", style: "danger" }]]
    });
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
  if (state.action === "admin_warranty_replace") {
    const ord = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(state.orderId).first();
    await setUserState(env, admin.telegram_id, null);
    if (!ord || !text) return true;
    await env.DB.prepare("UPDATE bot_orders SET delivered_key = ?, updated_at = ? WHERE id = ?").bind(text, nowSec(), ord.id).run();
    await Promise.all([
      sendMessage(
        env,
        ord.telegram_id,
        `<b>\u{1F501} Warranty Replacement Delivered</b>
Order: <code>${escHtml(ord.order_no)}</code>
Product: ${escHtml(ord.product_name)}

<b>New Account / Key:</b>
<code>${escHtml(text)}</code>`,
        { inline_keyboard: [[{ text: "My Orders", callback_data: "orders:list:0", style: "primary" }]] }
      ),
      sendMessage(env, admin.telegram_id, `Replacement sent for <code>${escHtml(ord.order_no)}</code>`)
    ]);
    return true;
  }
  if (state.action === "admin_warranty_reject") {
    const ord = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(state.orderId).first();
    await setUserState(env, admin.telegram_id, null);
    if (!ord) return true;
    const reason = text || "Warranty \u1005\u100A\u103A\u1038\u1000\u1019\u103A\u1038\u1001\u103B\u1000\u103A\u1014\u103E\u1004\u1037\u103A \u1019\u1000\u102D\u102F\u1000\u103A\u100A\u102E\u1015\u102B\u104B";
    await Promise.all([
      sendMessage(
        env,
        ord.telegram_id,
        `<b>Warranty Claim Update</b>
Order: <code>${escHtml(ord.order_no)}</code>
Status: <b>Rejected</b>
Reason: ${escHtml(reason)}`,
        { inline_keyboard: [[{ text: "\u{1F4AC} Support", callback_data: "sup:live", style: "success" }]] }
      ),
      sendMessage(env, admin.telegram_id, `Warranty claim rejected (${escHtml(ord.order_no)})`)
    ]);
    return true;
  }
  if (state.action === "admin_deliver_key") {
    const order = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(state.orderId).first();
    await setUserState(env, admin.telegram_id, null);
    if (!order) return true;
    await deliverOrderToCustomer(env, order, text, admin.telegram_id);
    return true;
  }
  if (state.action === "admin_reject_order") {
    const order = await env.DB.prepare("SELECT * FROM bot_orders WHERE id = ?").bind(state.orderId).first();
    await setUserState(env, admin.telegram_id, null);
    if (!order || order.status === "rejected" || order.status === "delivered") return true;
    await env.DB.prepare(
      "UPDATE bot_orders SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ?"
    ).bind(text || "Rejected", nowSec(), order.id).run();
    let refundNote = "";
    if (order.payment_method === "wallet") {
      await addBalance(env, order.telegram_id, order.total_amount);
      refundNote = `
Wallet Refund: <b>+${fmtMmk(order.total_amount)}</b>`;
    }
    await Promise.all([
      sendMessage(
        env,
        order.telegram_id,
        `<b>Order Rejected (${escHtml(order.order_no)})</b>
Reason: ${escHtml(text || "Rejected by Admin")}${refundNote}`
      ),
      sendMessage(env, admin.telegram_id, `Rejected: ${order.order_no}`)
    ]);
    return true;
  }
  if (state.action === "admin_reject_topup") {
    const top = await env.DB.prepare("SELECT * FROM bot_topups WHERE id = ?").bind(state.topupId).first();
    await setUserState(env, admin.telegram_id, null);
    if (!top) return true;
    await env.DB.prepare(
      "UPDATE bot_topups SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ?"
    ).bind(text || "Rejected", nowSec(), top.id).run();
    await Promise.all([
      sendMessage(
        env,
        top.telegram_id,
        `<b>Top-Up Rejected (${escHtml(top.topup_no)})</b>
Reason: ${escHtml(text || "Rejected")}`
      ),
      sendMessage(env, admin.telegram_id, `Rejected: ${top.topup_no}`)
    ]);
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
        { inline_keyboard: [[{ text: "Admin Panel", callback_data: "adm:home" }]] }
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
      { inline_keyboard: [[{ text: "Admin Panel", callback_data: "adm:home" }]] }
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
      inline_keyboard: [[{ text: "Admin Panel", callback_data: "adm:home" }]]
    });
    return true;
  }
  if (state.action === "admin_add_coupon") {
    const parts = text.split(/\s+/);
    const code = (parts[0] || "").toUpperCase();
    const discount = Number((parts[1] || "").replace(/[^0-9]/g, ""));
    const maxUses = Number((parts[2] || "100").replace(/[^0-9]/g, "")) || 100;
    if (!code || discount < 100) {
      await sendMessage(env, admin.telegram_id, "\u1025\u1015\u1019\u102C: <code>TM2000 2000 50</code>");
      return true;
    }
    await env.DB.prepare(
      "INSERT OR REPLACE INTO bot_coupons (code, discount_mmk, max_uses, used_count, active, created_at) VALUES (?, ?, ?, 0, 1, ?)"
    ).bind(code, discount, maxUses, nowSec()).run();
    await setUserState(env, admin.telegram_id, null);
    await sendMessage(
      env,
      admin.telegram_id,
      `Created Coupon: <code>${escHtml(code)}</code> (-${fmtMmk(discount)})`,
      { inline_keyboard: [[{ text: "Coupons", callback_data: "adm:coupons", style: "primary" }]] }
    );
    return true;
  }
  if (state.action === "admin_broadcast") {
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
      { inline_keyboard: [[{ text: "Admin Panel", callback_data: "adm:home" }]] }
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
function markSeen(updateId) {
  if (seenUpdates.has(updateId)) return false;
  seenUpdates.add(updateId);
  if (seenUpdates.size > 500) {
    const first = seenUpdates.values().next().value;
    if (first !== void 0) seenUpdates.delete(first);
  }
  return true;
}
async function processUpdate(env, update) {
  if (!markSeen(update.update_id)) return;
  if (update.callback_query) {
    const cb = update.callback_query;
    void answerCallback(env, cb.id);
    const [user, settings] = await Promise.all([getUserFast(env, cb.from), getSettings(env)]);
    if (user.banned) return;
    if (isAdmin(env, user.telegram_id)) {
      if (await handleAdminCallback(env, cb, user, settings)) return;
    }
    await handleCustomerCallback(env, cb, user, settings);
    return;
  }
  if (update.message && update.message.from && update.message.chat.type === "private") {
    const msg = update.message;
    const text = (msg.text || "").trim();
    const isStart = text.startsWith("/start");
    const [user, settings] = await Promise.all([
      getUserFast(env, msg.from, isStart),
      getSettings(env)
    ]);
    if (user.banned) return;
    const adminUser = isAdmin(env, user.telegram_id);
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
    if (text === "/wallet") {
      await showWalletHome(env, user);
      return;
    }
    if (text.startsWith("/search")) {
      const q = text.replace(/^\/search\s*/i, "");
      await handleSearchQuery(env, user.telegram_id, q);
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
      ctx.waitUntil(
        processUpdate(env, update).catch((err) => console.error("update error:", err))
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
  index_default as default
};