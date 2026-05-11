export type AppMode = 'chat' | 'image';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  pending?: boolean;
  error?: string;
}

export interface ImageArtifact {
  id: string;
  prompt: string;
  /** Base64 data URL — survives localStorage reloads */
  dataUrl: string;
  createdAt: number;
}

export interface ChatSession {
  id: string;
  title: string;
  mode: AppMode;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  images: ImageArtifact[];
}
