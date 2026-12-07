// Optional Layer 3 dynamic translator & persistent SHA-256 LRU cache
// for agy-approval-zh. Zero external dependencies (Node >= 22 built-in fetch).

import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { normalizePromptText } from '../../src/shared/dictionary.mjs';

const SAFETY_SYSTEM_PROMPT =
  '你是專業的系統安全與開發工具翻譯員。請將以下英文指令風險說明精準直譯為繁體中文（台灣慣用語）。' +
  '嚴格規則：1. 不可省略任何否定詞、檔案路徑、函式名稱、指令名稱或刪除／搬移／覆寫等風險行為；' +
  '2. 保留程式碼識別字與路徑原文（例如 shutil.rmtree、D:\\）；' +
  '3. 只輸出繁體中文譯文，不要加入開頭說明、引號或額外評論。';

export function sha256Text(raw) {
  return createHash('sha256').update(normalizePromptText(raw), 'utf8').digest('hex');
}

function writeJsonAtomic(filePath, obj, mode = 0o600) {
  const tmp = `${filePath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`;
  writeFileSync(tmp, `${JSON.stringify(obj, null, 2)}\n`, { encoding: 'utf8', mode });
  renameSync(tmp, filePath);
}

export class TranslationCache {
  constructor(filePath, maxEntries = 500) {
    this.filePath = filePath;
    this.maxEntries = maxEntries;
    this.map = new Map();
    this._load();
  }

  _load() {
    try {
      if (!existsSync(this.filePath)) return;
      const raw = JSON.parse(readFileSync(this.filePath, 'utf8'));
      if (raw && typeof raw === 'object' && Array.isArray(raw.entries)) {
        for (const item of raw.entries) {
          if (item && typeof item.key === 'string' && typeof item.zh === 'string') {
            this.map.set(item.key, {
              zh: item.zh,
              provider: String(item.provider || 'cache'),
              updatedAt: Number(item.updatedAt || Date.now()),
            });
          }
        }
      }
    } catch {
      /* ignore corrupt cache */
    }
  }

  _persist() {
    try {
      const entries = [];
      for (const [key, val] of this.map.entries()) {
        entries.push({ key, ...val });
      }
      writeJsonAtomic(this.filePath, { version: 1, entries }, 0o600);
    } catch {
      /* ignore write errors */
    }
  }

  get(englishText) {
    const key = sha256Text(englishText);
    if (!this.map.has(key)) return null;
    const val = this.map.get(key);
    // Refresh LRU order
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(englishText, zh, provider = 'unknown') {
    const key = sha256Text(englishText);
    this.map.delete(key);
    this.map.set(key, { zh: String(zh), provider, updatedAt: Date.now() });
    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      this.map.delete(oldestKey);
    }
    this._persist();
  }

  clear() {
    this.map.clear();
    this._persist();
  }

  size() {
    return this.map.size;
  }
}

export async function translateRiskText(englishText, dynamicConfig = {}, { fetchImpl = globalThis.fetch } = {}) {
  const text = normalizePromptText(englishText);
  if (!text) return { ok: false, error: 'Empty text' };

  const provider = String(dynamicConfig.provider || 'off');
  if (provider === 'off') {
    return { ok: false, skipped: true, reason: 'provider_off' };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, error: 'fetch is unavailable in this Node runtime' };
  }

  if (provider === 'gemini') {
    const apiKey = String(dynamicConfig.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return { ok: false, error: '尚未設定 Gemini API Key（可在控制面板填寫或設定環境變數 GEMINI_API_KEY）' };
    }
    const model = String(dynamicConfig.geminiModel || 'gemini-2.5-flash-lite').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const resp = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SAFETY_SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 320 },
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (!resp.ok) {
      return { ok: false, error: `Gemini API HTTP ${resp.status}` };
    }
    const data = await resp.json();
    const zh = String(data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '').trim();
    if (!zh) return { ok: false, error: 'Gemini 回傳空譯文' };
    return { ok: true, zh, provider: `gemini:${model}` };
  }

  if (provider === 'ollama') {
    const endpoint = String(dynamicConfig.ollamaEndpoint || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    const model = String(dynamicConfig.ollamaModel || 'qwen2.5:3b').trim();
    const resp = await fetchImpl(`${endpoint}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: 'system', content: SAFETY_SYSTEM_PROMPT },
          { role: 'user', content: text },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!resp.ok) {
      return { ok: false, error: `Ollama HTTP ${resp.status}` };
    }
    const data = await resp.json();
    const zh = String(data?.message?.content || '').trim();
    if (!zh) return { ok: false, error: 'Ollama 回傳空譯文' };
    return { ok: true, zh, provider: `ollama:${model}` };
  }

  if (provider === 'google-free') {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-TW&dt=t&q=${encodeURIComponent(text)}`;
    const resp = await fetchImpl(url, {
      method: 'GET',
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) {
      return { ok: false, error: `Google Translate HTTP ${resp.status}` };
    }
    const data = await resp.json();
    const segments = Array.isArray(data?.[0]) ? data[0].map((seg) => (Array.isArray(seg) ? seg[0] || '' : '')) : [];
    const zh = segments.join('').trim();
    if (!zh) return { ok: false, error: '翻譯服務回傳空結果' };
    return { ok: true, zh, provider: 'google-free' };
  }

  return { ok: false, error: `Unknown provider: ${provider}` };
}
