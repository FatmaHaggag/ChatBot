import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SettingsService } from './settings.service';
import { ChatMessage } from '../models/session.model';

const CHAT_URL = 'https://router.huggingface.co/v1/chat/completions';
/** Direct legacy API (production / no proxy — may hit CORS in the browser). */
const LEGACY_IMAGE_BASE = 'https://api-inference.huggingface.co/models';

/** HF expects `/models/org/model` with slashes between segments, not `org%2Fmodel`. */
function legacyModelPath(model: string): string {
  return model
    .trim()
    .split('/')
    .filter((s) => s.length > 0)
    .map((s) => encodeURIComponent(s))
    .join('/');
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string | null } }>;
  error?: { message?: string } | string;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class HuggingFaceService {
  private readonly settings = inject(SettingsService);

  private authHeaders(): HeadersInit {
    return {
      Authorization: `Bearer ${this.settings.token().trim()}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
  }

  async generateChatReply(model: string, history: ChatMessage[], userContent: string): Promise<string> {
    const system =
      'You are AI Orbit, a concise, friendly, and accurate assistant. Answer clearly in the same language as the user.';
    const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
      { role: 'system', content: system },
    ];
    for (const m of history) {
      if (m.pending || m.error) continue;
      const c = m.content.trim();
      if (!c) continue;
      messages.push({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: c,
      });
    }
    messages.push({ role: 'user', content: userContent.trim() });

    const body = {
      model: model.trim(),
      messages,
      max_tokens: 512,
      temperature: 0.7,
      stream: false,
    };

    const res = await fetch(CHAT_URL, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify(body),
    });

    const raw = await res.text();
    if (!res.ok) {
      throw new Error(this.describeHttpFailure(res.status, raw));
    }

    let data: ChatCompletionResponse;
    try {
      data = JSON.parse(raw) as ChatCompletionResponse;
    } catch {
      throw new Error(this.describeHttpFailure(res.status, raw));
    }

    if (typeof data.error === 'string') {
      throw new Error(data.error);
    }
    if (data.error && typeof data.error === 'object' && typeof data.error.message === 'string') {
      throw new Error(data.error.message);
    }

    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('Model returned an empty reply.');
    }
    return content.trim();
  }

  async generateImage(model: string, prompt: string): Promise<Blob> {
    const modelPath = legacyModelPath(model);
    const url = `https://router.huggingface.co/hf-inference/models/${modelPath}`;

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.settings.token().trim()}`,
          'Content-Type': 'application/json',
          Accept: 'image/*, application/json;q=0.9, */*;q=0.8',
        },
        body: JSON.stringify({ inputs: prompt }),
      });
    } catch (e) {
      throw new Error(e instanceof Error ? e.message : String(e));
    }

    const ct = res.headers.get('content-type') ?? '';

    if (!res.ok) {
      const raw = await res.text();
      throw new Error(this.describeHttpFailure(res.status, raw));
    }

    if (ct.includes('application/json')) {
      const raw = await res.text();
      let msg = raw;
      try {
        const j = JSON.parse(raw) as { error?: string; message?: string };
        msg = j.error ?? j.message ?? raw;
      } catch {
        /* keep raw */
      }
      throw new Error(msg.slice(0, 600) || 'Image model returned JSON instead of an image.');
    }

    return res.blob();
  }

  private describeHttpFailure(status: number, body: string): string {
    const trimmed = body.trim();
    if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
      if (status === 401 || status === 403) {
        return `HTTP ${status}: Unauthorized. Please check your API token in Settings.`;
      }
      if (status === 404) {
        return `HTTP ${status}: Model not found or not supported for Serverless Inference. Try another model in Settings.`;
      }
      return `HTTP ${status}: received an HTML error page (wrong URL or model). Try another model in Settings.`;
    }
    try {
      const j = JSON.parse(trimmed) as { error?: unknown; message?: unknown };
      const inner = j.error ?? j.message;
      if (typeof inner === 'string') return `HTTP ${status}: ${inner}`;
      if (inner != null) return `HTTP ${status}: ${JSON.stringify(inner).slice(0, 600)}`;
    } catch {
      /* not JSON */
    }
    const snippet = trimmed.slice(0, 400);
    return snippet ? `HTTP ${status}: ${snippet}` : `HTTP ${status}`;
  }
}
