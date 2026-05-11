import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { trigger, transition, style, animate } from '@angular/animations';
import { SessionStoreService } from './services/session-store.service';
import { SettingsService } from './services/settings.service';
import { HuggingFaceService } from './services/huggingface.service';
import { AppMode, ChatMessage } from './models/session.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  animations: [
    trigger('panelIn', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(8px)' }),
        animate('220ms ease-out', style({ opacity: 1, transform: 'translateY(0)' })),
      ]),
      transition(':leave', [animate('160ms ease-in', style({ opacity: 0, transform: 'translateY(6px)' }))]),
    ]),
  ],
})
export class AppComponent {
  private readonly sessions = inject(SessionStoreService);
  readonly settings = inject(SettingsService);
  private readonly hf = inject(HuggingFaceService);

  readonly sidebarOpen = signal(true);
  readonly settingsOpen = signal(false);

  readonly tokenDraft = signal('');
  readonly chatModelDraft = signal('');
  readonly imageModelDraft = signal('');

  readonly active = this.sessions.activeSession;
  readonly list = this.sessions.orderedSessions;

  readonly mode = computed(() => this.active()?.mode ?? 'chat');

  constructor() {
    this.chatModelDraft.set(this.settings.chatModelId());
    this.imageModelDraft.set(this.settings.imageModelId());
  }

  toggleSidebar(): void {
    this.sidebarOpen.update((v) => !v);
  }

  openSettings(): void {
    this.tokenDraft.set(this.settings.token());
    this.chatModelDraft.set(this.settings.chatModelId());
    this.imageModelDraft.set(this.settings.imageModelId());
    this.settingsOpen.set(true);
  }

  closeSettings(): void {
    this.settingsOpen.set(false);
  }

  saveSettings(): void {
    this.settings.setToken(this.tokenDraft());
    this.settings.setChatModel(this.chatModelDraft().trim() || this.settings.chatModelId());
    this.settings.setImageModel(this.imageModelDraft().trim() || this.settings.imageModelId());
    this.closeSettings();
  }

  setMode(mode: AppMode): void {
    this.sessions.setModeForActive(mode);
  }

  newSession(): void {
    const m = this.mode();
    this.sessions.createSession(m);
  }

  pickSession(id: string): void {
    this.sessions.selectSession(id);
  }

  removeSession(id: string, ev: Event): void {
    ev.stopPropagation();
    this.sessions.deleteSessionWithCleanup(id);
  }

  async sendChat(text: string): Promise<void> {
    const session = this.active();
    if (!session || !text.trim() || !this.settings.hasToken()) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text.trim(),
      createdAt: Date.now(),
    };
    const assistantId = crypto.randomUUID();
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
      pending: true,
    };

    this.sessions.appendMessage(session.id, userMsg);
    this.sessions.appendMessage(session.id, assistantMsg);

    const fresh = this.sessions.activeSession();
    if (!fresh) return;
    const history = fresh.messages.filter((m) => m.id !== assistantId && m.id !== userMsg.id);
    const model = this.settings.chatModelId();

    try {
      const reply = await this.hf.generateChatReply(model, history, userMsg.content);
      this.sessions.updateMessage(session.id, assistantId, {
        content: reply,
        pending: false,
        error: undefined,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : `Request failed: ${String(e)}`;
      this.sessions.updateMessage(session.id, assistantId, {
        content: '',
        pending: false,
        error: msg,
      });
    }
  }

  readonly imagePrompt = signal('');
  readonly imageBusy = signal(false);

  private blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error ?? new Error('read failed'));
      r.readAsDataURL(blob);
    });
  }

  async generateImage(): Promise<void> {
    const session = this.active();
    const prompt = this.imagePrompt().trim();
    if (!session || !prompt || !this.settings.hasToken()) return;

    this.imageBusy.set(true);
    const model = this.settings.imageModelId();

    try {
      const blob = await this.hf.generateImage(model, prompt);
      const dataUrl = await this.blobToDataUrl(blob);
      this.sessions.addImage(session.id, {
        id: crypto.randomUUID(),
        prompt,
        dataUrl,
        createdAt: Date.now(),
      });
      this.imagePrompt.set('');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Image request failed.';
      window.alert(msg);
    } finally {
      this.imageBusy.set(false);
    }
  }
}
