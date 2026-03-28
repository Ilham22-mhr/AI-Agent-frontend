import {
  Component, OnInit, OnDestroy,
  ViewChild, ElementRef, AfterViewChecked,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChatService } from '../../services/chat.service';
import { VoiceService } from '../../services/voice.service';
import { Message, UploadResponse, PdfDocument, ConversationHistory } from '../../models/models';

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chat.component.html',
  styleUrls: ['./chat.component.css']
})
export class ChatComponent implements OnInit, OnDestroy, AfterViewChecked {

  @ViewChild('messagesContainer') messagesContainer!: ElementRef;
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;

  messages: Message[] = [];
  inputText = '';
  sessionId = this.newSessionId();

  isLoading    = false;
  isListening  = false;
  isUploading  = false;
  isSpeaking   = false;
  autoSpeak    = true;
  serverOnline = false;

  pdfLoaded   = false;
  pdfFilename = '';
  allPdfs: PdfDocument[] = [];

  // ✅ Sidebar ouverte par défaut
  showHistory    = true;
  historyLoading = false;
  allSessions: string[] = [];
  historyMessages: ConversationHistory[] = [];
  selectedSession = '';

  private scrollNeeded = false;

  constructor(
    public chatService: ChatService,
    public voiceService: VoiceService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.addMsg('assistant', 'Votre assistantPDF, Comment puis-je vous aider ?');

    this.chatService.healthCheck().subscribe({
      next: () => {
        this.serverOnline = true;
        this.addSystem('');
        this.loadPdfs();
        this.loadSessions();
      },
      error: () => this.addSystem(' Serveur non disponible. Démarrez Spring Boot sur le port 8080.')
    });
  }

  ngOnDestroy(): void {
    this.voiceService.stopListening();
    this.voiceService.stopSpeaking();
  }

  ngAfterViewChecked(): void {
    if (this.scrollNeeded) {
      this.scrollBottom();
      this.scrollNeeded = false;
    }
  }

  onFileInputClick(): void {
    this.fileInput?.nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      this.addSystem(' Seuls les fichiers PDF sont acceptés.');
      return;
    }

    this.isUploading = true;
    this.addSystem(`Chargement de "${file.name}"...`);

    this.chatService.uploadPdf(file).subscribe({
      next: (res: UploadResponse) => {
        this.isUploading = false;
        this.pdfLoaded   = true;
        this.pdfFilename = res.filename;
        this.addSystem(` "${res.filename}" chargé — ${res.chunksCreated} segments. Posez vos questions!`);
        this.loadPdfs();
        this.cdr.detectChanges();
      },
      error: err => {
        this.isUploading = false;
        this.addSystem(` Erreur upload: ${err.error?.message || 'Vérifiez le serveur.'}`);
        this.cdr.detectChanges();
      }
    });
  }

  loadPdfs(): void {
    this.chatService.getAllPdfs().subscribe({
      next: pdfs => { this.allPdfs = pdfs; this.cdr.detectChanges(); },
      error: () => {}
    });
  }

  selectPdf(pdf: PdfDocument): void {
    this.pdfFilename = pdf.filename;
    this.pdfLoaded   = true;
    this.addSystem(`📄 PDF sélectionné: "${pdf.filename}"`);
  }

  deletePdf(pdf: PdfDocument): void {
    if (!confirm(`Supprimer "${pdf.filename}" ?`)) return;
    this.chatService.deletePdf(pdf.id).subscribe({
      next: () => {
        if (this.pdfFilename === pdf.filename) {
          this.pdfLoaded   = false;
          this.pdfFilename = '';
        }
        this.addSystem(`🗑️ "${pdf.filename}" supprimé.`);
        this.loadPdfs();
        this.cdr.detectChanges();
      },
      error: () => this.addSystem(' Erreur lors de la suppression.')
    });
  }

  deleteAllDuplicates(): void {
    if (!confirm('Supprimer tous les doublons ?')) return;
    this.chatService.deleteDuplicates().subscribe({
      next: (res: any) => {
        this.loadPdfs();
        this.addSystem(`🗑️ ${res.message}`);
        this.cdr.detectChanges();
      }
    });
  }

  sendText(): void {
    const text = this.inputText.trim();
    if (!text) return;
    this.inputText = '';
    this.send(text, false);
  }

  send(text: string, isVoice: boolean): void {
    if (!text.trim() || this.isLoading) return;

    this.addMsg('user', text, isVoice);
    this.isLoading = true;
    this.cdr.detectChanges();

    this.chatService.chat(text, this.sessionId, this.pdfFilename).subscribe({
      next: res => {
        this.isLoading = false;
        this.addMsg('assistant', res.answer);
        this.cdr.detectChanges();
        this.loadSessions();

        if (this.autoSpeak && res.answer) {
          const cleanText = this.cleanForSpeech(res.answer);
          this.isSpeaking = true;
          this.voiceService.speak(cleanText);
          const t = setInterval(() => {
            if (!this.voiceService.isSpeaking()) {
              this.isSpeaking = false;
              this.cdr.detectChanges();
              clearInterval(t);
            }
          }, 500);
        }
      },
      error: err => {
        this.isLoading = false;
        const msg = err.status === 0
          ? ' Serveur inaccessible. Vérifiez que Spring Boot tourne sur le port 8080.'
          : ` Erreur ${err.status}: ${err.error?.error || err.message}`;
        this.addSystem(msg);
        this.cdr.detectChanges();
      }
    });
  }

  private cleanForSpeech(text: string): string {
    return text
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/#{1,6}\s*/g, '')
      .replace(/^\s*[-•*]\s+/gm, '')
      .replace(/`{1,3}[^`]*`{1,3}/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/_{1,2}(.+?)_{1,2}/g, '$1')
      .replace(/\n{2,}/g, '. ')
      .replace(/\n/g, ' ')
      .trim();
  }

  toggleVoice(): void {
    if (this.isListening) {
      this.isListening = false;
      this.voiceService.stopListening();
      this.cdr.detectChanges();
      return;
    }

    if (!this.voiceService.isSupported) {
      this.addSystem('Reconnaissance vocale non supportée. Utilisez Chrome ou Edge.');
      return;
    }

    this.voiceService.stopSpeaking();
    this.isSpeaking = false;

    setTimeout(() => {
      this.isListening = true;
      this.cdr.detectChanges();

      this.voiceService.startListening('fr-FR').subscribe({
        next: t => {
          this.isListening = false;
          this.cdr.detectChanges();
          if (t.trim()) this.send(t, true);
        },
        error: e => {
          this.isListening = false;
          const msg = e.toString().includes('network')
            ? ' Microphone: Erreur réseau. Ouvrez http://localhost:4200.'
            : e.toString().includes('not-allowed')
              ? ' Microphone refusé. Autorisez le micro dans votre navigateur.'
              : ` Microphone: ${e}`;
          this.addSystem(msg);
          this.cdr.detectChanges();
        }
      });
    }, 300);
  }

  stopSpeaking(): void {
    this.voiceService.stopSpeaking();
    this.isSpeaking = false;
    this.cdr.detectChanges();
  }

  loadSessions(): void {
    this.chatService.getAllSessions().subscribe({
      next: s => { this.allSessions = s; this.cdr.detectChanges(); },
      error: () => {}
    });
  }

  loadHistory(sessionId: string): void {
    this.selectedSession = sessionId;
    this.historyLoading  = true;
    this.chatService.getHistory(sessionId).subscribe({
      next: h => {
        this.historyMessages = h;
        this.historyLoading  = false;
        this.cdr.detectChanges();
      },
      error: () => this.historyLoading = false
    });
  }

  restoreSession(sessionId: string): void {
    this.chatService.getHistory(sessionId).subscribe({
      next: history => {
        this.messages    = [];
        this.sessionId   = sessionId;
        this.showHistory = false;
        history.forEach(h => this.addMsg(h.role as any, h.message));
        this.addSystem(` Session restaurée: "${sessionId}"`);
        this.cdr.detectChanges();
      }
    });
  }
  deleteSession(sessionId: string): void {
    this.chatService.clearSession(sessionId).subscribe({
      next: () => {
        this.allSessions = this.allSessions.filter(s => s !== sessionId);

        if (this.selectedSession === sessionId) {
          this.selectedSession = '';
          this.historyMessages = [];
        }
        if (this.sessionId === sessionId) {
          this.messages = [];
          this.sessionId = this.newSessionId();
          this.addMsg('assistant', 'Votre assistantPDF, Comment puis-je vous aider ?');
        }
        this.cdr.detectChanges();
      },
      error: () => this.addSystem('Erreur lors de la suppression.')
    });
  }

  newChat(): void {
    this.messages = [];
    this.chatService.clearSession(this.sessionId).subscribe();
    this.sessionId = this.newSessionId();
    this.addMsg('assistant', 'Votre assistantPDF, Comment puis-je vous aider ?');
    this.loadSessions();
    this.cdr.detectChanges();
  }

  onEnter(e: KeyboardEvent): void {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.sendText();
    }
  }

  formatSize(b: number): string {
    if (b < 1024) return b + ' o';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' Ko';
    return (b / 1048576).toFixed(1) + ' Mo';
  }

  formatDate(d: string): string {
    return new Date(d).toLocaleString('fr-FR', {
      day: '2-digit', month: '2-digit', year: '2-digit',
      hour: '2-digit', minute: '2-digit'
    });
  }

  formatTime(d: Date): string {
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  private addMsg(role: 'user' | 'assistant' | 'system', text: string, isVoice = false): void {
    this.messages.push({ id: this.uid(), role, text, timestamp: new Date(), isVoice });
    this.scrollNeeded = true;
    this.cdr.detectChanges();
  }

  private addSystem(text: string): void {
    this.addMsg('system', text);
  }

  private scrollBottom(): void {
    try {
      if (this.messagesContainer) {
        const el = this.messagesContainer.nativeElement;
        el.scrollTop = el.scrollHeight;
      }
    } catch (e) {}
  }

  private newSessionId(): string {
    return 'sess-' + Math.random().toString(36).substring(2, 11);
  }

  private uid(): string {
    return Math.random().toString(36).substring(2, 9);
  }
}
