import { Injectable, computed, signal } from '@angular/core';
import { AppMode, ChatMessage, ChatSession, ImageArtifact } from '../models/session.model';

const STORAGE_KEY = 'ai-orbit-sessions-v1';
const ACTIVE_KEY = 'ai-orbit-active-session';

function uid(): string {
  return crypto.randomUUID();
}

@Injectable({ providedIn: 'root' })
export class SessionStoreService {
  private readonly sessions = signal<ChatSession[]>(this.load());
  readonly activeId = signal<string | null>(this.loadActive());

  readonly activeSession = computed(() => {
    const id = this.activeId();
    if (!id) return null;
    return this.sessions().find((s) => s.id === id) ?? null;
  });

  readonly orderedSessions = computed(() =>
    [...this.sessions()].sort((a, b) => b.updatedAt - a.updatedAt),
  );

  constructor() {
    if (this.sessions().length === 0) {
      this.createSession('chat');
    } else if (!this.activeId() || !this.sessions().some((s) => s.id === this.activeId())) {
      this.activeId.set(this.orderedSessions()[0]?.id ?? null);
      this.persistActive();
    }
  }

  private load(): ChatSession[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.map((s) => {
        const session = s as Partial<ChatSession>;
        return {
          ...session,
          messages: Array.isArray(session.messages) ? session.messages : [],
          images: Array.isArray(session.images)
            ? session.images
                .map((img: unknown) => {
                  const entry = img as Record<string, unknown>;
                  const dataUrl =
                    typeof entry['dataUrl'] === 'string'
                      ? entry['dataUrl']
                      : typeof entry['objectUrl'] === 'string'
                      ? entry['objectUrl']
                      : '';
                  return { ...entry, dataUrl } as ImageArtifact;
                })
                .filter((img) => img.dataUrl.length > 0)
            : [],
        } as ChatSession;
      });
    } catch {
      return [];
    }
  }

  private loadActive(): string | null {
    return localStorage.getItem(ACTIVE_KEY);
  }

  private persist(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.sessions()));
  }

  private persistActive(): void {
    const id = this.activeId();
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  }

  setModeForActive(mode: AppMode): void {
    const id = this.activeId();
    if (!id) return;
    this.patchSession(id, (s) => ({ ...s, mode, updatedAt: Date.now() }));
  }

  createSession(mode: AppMode): ChatSession {
    const now = Date.now();
    const session: ChatSession = {
      id: uid(),
      title: mode === 'chat' ? 'New orbit' : 'New canvas',
      mode,
      createdAt: now,
      updatedAt: now,
      messages: [],
      images: [],
    };
    this.sessions.update((list) => [session, ...list]);
    this.activeId.set(session.id);
    this.persist();
    this.persistActive();
    return session;
  }

  selectSession(id: string): void {
    if (!this.sessions().some((s) => s.id === id)) return;
    this.activeId.set(id);
    this.persistActive();
  }

  deleteSession(id: string): void {
    this.sessions.update((list) => list.filter((s) => s.id !== id));
    if (this.activeId() === id) {
      const next = this.sessions()[0]?.id ?? null;
      this.activeId.set(next);
      this.persistActive();
    }
    if (this.sessions().length === 0) {
      this.createSession('chat');
    } else {
      this.persist();
    }
  }

  renameSession(id: string, title: string): void {
    const t = title.trim() || 'Untitled';
    this.patchSession(id, (s) => ({ ...s, title: t, updatedAt: Date.now() }));
  }

  appendMessage(sessionId: string, message: ChatMessage): void {
    this.patchSession(sessionId, (s) => ({
      ...s,
      messages: [...s.messages, message],
      updatedAt: Date.now(),
      title:
        s.messages.length === 0 && message.role === 'user'
          ? this.titleFromContent(message.content)
          : s.title,
    }));
  }

  updateMessage(sessionId: string, messageId: string, patch: Partial<ChatMessage>): void {
    this.patchSession(sessionId, (s) => ({
      ...s,
      messages: s.messages.map((m) => (m.id === messageId ? { ...m, ...patch } : m)),
      updatedAt: Date.now(),
    }));
  }

  addImage(sessionId: string, artifact: ImageArtifact): void {
    this.patchSession(sessionId, (s) => ({
      ...s,
      images: [artifact, ...s.images],
      updatedAt: Date.now(),
      title: s.images.length === 0 ? this.titleFromContent(artifact.prompt) : s.title,
    }));
  }

  deleteSessionWithCleanup(id: string): void {
    this.deleteSession(id);
  }

  private titleFromContent(text: string): string {
    const t = text.replace(/\s+/g, ' ').trim();
    if (!t) return 'Untitled';
    return t.length > 48 ? `${t.slice(0, 45)}…` : t;
  }

  private patchSession(id: string, fn: (s: ChatSession) => ChatSession): void {
    this.sessions.update((list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx === -1) return list;
      const next = [...list];
      next[idx] = fn(next[idx]);
      return next;
    });
    this.persist();
  }
}
