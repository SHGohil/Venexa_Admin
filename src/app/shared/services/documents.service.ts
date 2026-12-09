import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalErrorDialog } from '../interceptors/http-error.context';

export type DocumentKind = 'quote' | 'invoice' | 'receipt' | 'agreement' | 'creditnote';

export interface DocumentDraft {
  to: string | null;
  toName: string | null;
  subject: string;
  message: string;
  problem: string | null;
  emailEnabled: boolean;
  emailReady: boolean;
  provider: string;
  lastSent: { to: string | null; at: string; status: string } | null;
}

export interface DocumentLogRow { messageId: number; kind: string | null; to: string | null; subject: string | null; status: string; error: string | null; createdDate: string; sentAt: string | null; sentBy: string | null; }

export interface AgreementRow {
  agreementId: number;
  eventsId: number;
  version: number;
  title: string;
  status: 'Draft' | 'Sent' | 'Signed' | 'Void';
  createdDate: string;
  sentAt: string | null;
  signedAt: string | null;
  signedName: string | null;
  signedVia: string | null;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface AgreementDetail { agreement: AgreementRow; body: string; bodyHash: string | null; }

export interface DocumentSettings {
  emailEnabled: boolean;
  emailFromName: string | null;
  emailReplyTo: string | null;
  emailProvider: string;
  emailReady: boolean;
  agreementTemplate: string | null;
  defaultAgreementTemplate: string;
  placeholders: string[];
  requireAgreement: boolean;
}

/** PDF files, emailing documents to customers, and the booking agreement. */
@Injectable({ providedIn: 'root' })
export class DocumentsService {
  private http = inject(HttpClient);

  private readonly api = environment.backendAPIURL;

  // These screens show the API's own messages, so the global pop-up is skipped.
  private readonly own = { context: skipGlobalErrorDialog() };

  private pdfPath(kind: DocumentKind, id: number): string {
    switch (kind) {
      case 'quote': return `${this.api}/Quotes/${id}/pdf`;
      case 'invoice': return `${this.api}/Invoices/${id}/pdf`;
      case 'receipt': return `${this.api}/Payments/${id}/pdf`;
      case 'creditnote': return `${this.api}/CreditNotes/${id}/pdf`;
      default: return `${this.api}/Agreements/${id}/pdf`;
    }
  }

  /** The file itself; the caller saves it. */
  pdf(kind: DocumentKind, id: number): Observable<Blob> {
    return this.http.get(this.pdfPath(kind, id), { responseType: 'blob', ...this.own });
  }

  draft(kind: DocumentKind, id: number): Observable<DocumentDraft> {
    return this.http.get<DocumentDraft>(`${this.api}/Documents/draft`, { params: { kind, id }, ...this.own });
  }

  send(body: { kind: DocumentKind; id: number; to: string; toName?: string | null; subject: string; message: string }): Observable<{ messageId: number; status: string; error: string | null }> {
    return this.http.post<{ messageId: number; status: string; error: string | null }>(`${this.api}/Documents/send`, body, this.own);
  }

  log(eventId: number): Observable<DocumentLogRow[]> { return this.http.get<DocumentLogRow[]>(`${this.api}/Documents/log`, { params: { eventId }, ...this.own }); }

  // ---- agreements ---------------------------------------------------------------------------------------------

  agreements(eventId: number): Observable<AgreementRow[]> { return this.http.get<AgreementRow[]>(`${this.api}/Agreements`, { params: { eventId }, ...this.own }); }
  agreement(id: number): Observable<AgreementDetail> { return this.http.get<AgreementDetail>(`${this.api}/Agreements/${id}`, this.own); }
  createAgreement(eventsId: number): Observable<AgreementDetail> { return this.http.post<AgreementDetail>(`${this.api}/Agreements`, { eventsId }, this.own); }
  editAgreement(id: number, title: string, body: string): Observable<void> { return this.http.post<void>(`${this.api}/Agreements/${id}`, { title, body }, this.own); }
  sendAgreement(id: number): Observable<void> { return this.http.post<void>(`${this.api}/Agreements/${id}/send`, {}, this.own); }
  voidAgreement(id: number, reason: string): Observable<void> { return this.http.post<void>(`${this.api}/Agreements/${id}/void`, { reason }, this.own); }
  recordSignature(id: number, name: string): Observable<void> { return this.http.post<void>(`${this.api}/Agreements/${id}/record-signature`, { name }, this.own); }

  // ---- settings ----------------------------------------------------------------------------------------------------

  settings(quiet = false): Observable<DocumentSettings> { return this.http.get<DocumentSettings>(`${this.api}/Settings/documents`, quiet ? { context: skipGlobalErrorDialog() } : {}); }
  saveSettings(body: { emailEnabled?: boolean; emailFromName?: string | null; emailReplyTo?: string | null; agreementTemplate?: string | null; requireAgreement?: boolean }): Observable<void> {
    return this.http.post<void>(`${this.api}/Settings/documents`, body, this.own);
  }
}
