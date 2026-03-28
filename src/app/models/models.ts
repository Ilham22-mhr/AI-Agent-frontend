export interface ChatRequest {
  question: string;
  sessionId: string;
  pdfFilename?: string;
}

export interface ChatResponse {
  answer: string;
  sessionId: string;
}

export interface UploadResponse {
  message: string;
  filename: string;
  chunksCreated: number;
  success: boolean;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: Date;
  isVoice?: boolean;
}

export interface ConversationHistory {
  id: number;
  sessionId: string;
  role: string;
  message: string;
  pdfFilename: string;
  createdAt: string;
}

export interface PdfDocument {
  id: number;
  filename: string;
  fileSize: number;
  chunksCreated: number;
  uploadedAt: string;
}
