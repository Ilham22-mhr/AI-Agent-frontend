import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ChatRequest, ChatResponse, UploadResponse, ConversationHistory, PdfDocument } from '../models/models';

@Injectable({ providedIn: 'root' })
export class ChatService {

  private readonly API = 'http://localhost:8080/api/agent';

  constructor(private http: HttpClient) {}

  uploadPdf(file: File): Observable<UploadResponse> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<UploadResponse>(`${this.API}/upload-pdf`, form);
  }

  getAllPdfs(): Observable<PdfDocument[]> {
    return this.http.get<PdfDocument[]>(`${this.API}/pdfs`);
  }


  deletePdf(id: number): Observable<any> {
    return this.http.delete(`${this.API}/pdf/${id}`);
  }


  deleteDuplicates(): Observable<any> {
    return this.http.delete(`${this.API}/pdfs/duplicates`);
  }

  chat(question: string, sessionId: string, pdfFilename?: string): Observable<ChatResponse> {
    const body: ChatRequest = { question, sessionId, pdfFilename };
    return this.http.post<ChatResponse>(`${this.API}/chat`, body);
  }

  getHistory(sessionId: string): Observable<ConversationHistory[]> {
    return this.http.get<ConversationHistory[]>(`${this.API}/history/${sessionId}`);
  }

  getAllSessions(): Observable<string[]> {
    return this.http.get<string[]>(`${this.API}/sessions`);
  }

  clearSession(sessionId: string): Observable<any> {
    return this.http.delete(`${this.API}/session/${sessionId}`);
  }

  healthCheck(): Observable<any> {
    return this.http.get(`${this.API}/health`);
  }
}
