import { Injectable, signal } from '@angular/core';

const TOKEN_KEY = 'ai-orbit-hf-token';
const CHAT_MODEL_KEY = 'ai-orbit-chat-model';
const IMAGE_MODEL_KEY = 'ai-orbit-image-model';

/** Routed on many providers (Groq, Together, …); `:fastest` picks among ones you enabled in HF settings. */
const DEFAULT_CHAT_MODEL = 'openai/gpt-oss-20b:fastest';

/** Earlier defaults had no inferenceProviderMapping — router returns 400 model_not_supported. */
const DEPRECATED_CHAT_DEFAULTS = new Set([
  'HuggingFaceTB/SmolLM2-1.7B-Instruct',
  'HuggingFaceTB/SmolLM2-360M-Instruct',
]);

function readChatModelFromStorage(): string {
  const raw = localStorage.getItem(CHAT_MODEL_KEY);
  if (!raw) return DEFAULT_CHAT_MODEL;
  if (DEPRECATED_CHAT_DEFAULTS.has(raw.trim())) {
    localStorage.setItem(CHAT_MODEL_KEY, DEFAULT_CHAT_MODEL);
    return DEFAULT_CHAT_MODEL;
  }
  return raw;
}

/** Hub marks `stabilityai/sd-turbo` with `inference: false` — legacy API returns 404. */
const DEFAULT_IMAGE_MODEL = 'black-forest-labs/FLUX.1-schnell';

const DEPRECATED_IMAGE_DEFAULTS = new Set([
  'stabilityai/sd-turbo',
  'stable-diffusion-v1-5/stable-diffusion-v1-5',
]);

function readImageModelFromStorage(): string {
  const raw = localStorage.getItem(IMAGE_MODEL_KEY);
  if (!raw) return DEFAULT_IMAGE_MODEL;
  if (DEPRECATED_IMAGE_DEFAULTS.has(raw.trim())) {
    localStorage.setItem(IMAGE_MODEL_KEY, DEFAULT_IMAGE_MODEL);
    return DEFAULT_IMAGE_MODEL;
  }
  return raw;
}

@Injectable({ providedIn: 'root' })
export class SettingsService {
  readonly token = signal<string>(this.readToken());
  readonly chatModelId = signal<string>(readChatModelFromStorage());
  readonly imageModelId = signal<string>(readImageModelFromStorage());

  private readToken(): string {
    let v = localStorage.getItem(TOKEN_KEY) ?? '';
    v = v.trim();
    if (/^bearer\s+/i.test(v)) {
      v = v.replace(/^bearer\s+/i, '').trim();
    }
    return v;
  }

  hasToken(): boolean {
    return this.token().trim().length > 0;
  }

  setToken(value: string): void {
    let v = value.trim();
    if (/^bearer\s+/i.test(v)) {
      v = v.replace(/^bearer\s+/i, '').trim();
    }
    if (v) {
      localStorage.setItem(TOKEN_KEY, v);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
    this.token.set(v);
  }

  setChatModel(id: string): void {
    localStorage.setItem(CHAT_MODEL_KEY, id);
    this.chatModelId.set(id);
  }

  setImageModel(id: string): void {
    localStorage.setItem(IMAGE_MODEL_KEY, id);
    this.imageModelId.set(id);
  }
}
