import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class VoiceService {

  private recognition: any = null;
  private synth: SpeechSynthesis = window.speechSynthesis;
  private voices: SpeechSynthesisVoice[] = [];

  readonly isSupported: boolean =
    'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;

  constructor() {
    this.loadVoices();
    if (this.synth) {
      this.synth.onvoiceschanged = () => this.loadVoices();
    }
  }

  private loadVoices(): void {
    this.voices = this.synth.getVoices();
  }

  startListening(lang = 'fr-FR'): Observable<string> {
    return new Observable(observer => {
      if (!this.isSupported) {
        observer.error('Reconnaissance vocale non supportée. Utilisez Chrome ou Edge.');
        return;
      }

      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      this.recognition = new SR();
      this.recognition.lang = lang;
      this.recognition.continuous = false;
      this.recognition.interimResults = false;

      this.recognition.onresult = (e: any) => {
        const transcript = e.results[0][0].transcript;
        observer.next(transcript);
        observer.complete();
      };

      this.recognition.onerror = (e: any) => {
        if (e.error === 'not-allowed') observer.error('Accès micro refusé.');
        else if (e.error === 'no-speech') observer.error('Aucun son détecté. Réessayez.');
        else observer.error(`Erreur: ${e.error}`);
      };

      this.recognition.start();
      return () => this.recognition?.stop();
    });
  }

  stopListening(): void {
    this.recognition?.stop();
    this.recognition = null;
  }


  speak(text: string, lang = 'fr-FR'): void {
    if (!this.synth) return;
    this.synth.cancel();


    const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
    sentences.forEach(sentence => {
      const utt = new SpeechSynthesisUtterance(sentence.trim());
      utt.lang = lang;
      utt.rate = 1.0;
      utt.pitch = 1.0;
      utt.volume = 1.0;
      const frVoice = this.voices.find(v => v.lang.startsWith('fr'));
      if (frVoice) utt.voice = frVoice;
      this.synth.speak(utt);
    });
  }

  stopSpeaking(): void { this.synth?.cancel(); }

  isSpeaking(): boolean { return this.synth?.speaking ?? false; }
}
