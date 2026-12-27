import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, type User } from 'firebase/auth';
import { initOptionalFirebase } from './firebaseSync';
import type { FirebaseCustomConfig } from '../types';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  'https://www.googleapis.com/auth/contacts',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
] as const;

export class WorkspaceUnauthorizedError extends Error {
  constructor(message = 'انتهت صلاحية جلسة Google Workspace، يرجى تسجيل الدخول بحساب Google مجدداً.') {
    super(message);
    this.name = 'WorkspaceUnauthorizedError';
  }
}

// Strict in-memory token cache (NEVER persisted to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export function getWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedAccessToken = null;
}

export async function initWorkspaceAuth(
  fbConfig: FirebaseCustomConfig | undefined,
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthMissing?: () => void
): Promise<() => void> {
  const res = await initOptionalFirebase(fbConfig);
  if (!res.ready || !res.auth) {
    cachedAccessToken = null;
    onAuthMissing?.();
    return () => undefined;
  }
  return onAuthStateChanged(res.auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      onAuthMissing?.();
    }
  });
}

export async function signInWorkspaceWithGoogle(
  fbConfig?: FirebaseCustomConfig
): Promise<{ user: User; accessToken: string }> {
  const res = await initOptionalFirebase(fbConfig);
  if (!res.ready || !res.auth) {
    throw new Error('تعذر تهيئة خدمة المصادقة السحابية.');
  }

  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent select_account' });

  isSigningIn = true;
  try {
    const result = await signInWithPopup(res.auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('تعذر الحصول على رمز الوصول من Google Auth.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function logoutWorkspace(fbConfig?: FirebaseCustomConfig): Promise<void> {
  cachedAccessToken = null;
  const res = await initOptionalFirebase(fbConfig);
  if (res.ready && res.auth) {
    await res.auth.signOut().catch(() => undefined);
  }
}

async function wsFetch<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const token = cachedAccessToken;
  if (!token) {
    throw new WorkspaceUnauthorizedError('يرجى ربط حساب Google أولاً للحصول على جلسة نشطة.');
  }
  const headers = new Headers(init?.headers ?? {});
  headers.set('Authorization', `Bearer ${token}`);
  if (init?.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, { ...init, headers });
  if (response.status === 401) {
    cachedAccessToken = null;
    throw new WorkspaceUnauthorizedError();
  }
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    let parsedMsg = text;
    try {
      const json = JSON.parse(text) as { error?: { message?: string } };
      if (json?.error?.message) parsedMsg = json.error.message;
    } catch {
      // keep raw text
    }
    throw new Error(parsedMsg || `Workspace HTTP ${response.status}`);
  }
  if (response.status === 204) return {} as T;
  return (await response.json()) as T;
}

// ---------------------------------------------------------------------------
// 1. Google Drive & Google Picker
// ---------------------------------------------------------------------------
export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  size?: string;
}

export async function listDriveFiles(query?: string, pageSize = 20): Promise<DriveFileItem[]> {
  const params = new URLSearchParams({
    pageSize: String(pageSize),
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,size)',
    orderBy: 'modifiedTime desc',
  });
  const baseQ = 'trashed = false';
  params.set('q', query?.trim() ? `${baseQ} and (${query.trim()})` : baseQ);
  const data = await wsFetch<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`
  );
  return data.files ?? [];
}

export async function uploadTextFileToDrive(
  name: string,
  content: string,
  mimeType = 'text/plain; charset=utf-8'
): Promise<DriveFileItem> {
  const token = cachedAccessToken;
  if (!token) throw new WorkspaceUnauthorizedError();

  const metadata = { name, mimeType: mimeType.split(';')[0] };
  const boundary = `smart_prep_boundary_${Date.now()}`;
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const response = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,modifiedTime',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  if (response.status === 401) {
    cachedAccessToken = null;
    throw new WorkspaceUnauthorizedError();
  }
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return (await response.json()) as DriveFileItem;
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const safeId = encodeURIComponent(fileId.trim());
  await wsFetch(`https://www.googleapis.com/drive/v3/files/${safeId}`, { method: 'DELETE' });
}

interface GooglePickerGlobal {
  load: (api: string, cb: () => void) => void;
}
interface GooglePickerBuilderNamespace {
  picker: {
    PickerBuilder: new () => {
      addView: (viewId: unknown) => unknown;
      setOAuthToken: (token: string) => unknown;
      setCallback: (cb: (data: { action: string; docs?: { id: string; name: string; url?: string; mimeType?: string }[] }) => void) => unknown;
      setOrigin: (origin: string) => unknown;
      build: () => { setVisible: (v: boolean) => void };
    };
    ViewId: { DOCS: unknown };
    Action: { PICKED: string };
  };
}

let gapiScriptPromise: Promise<void> | null = null;
function loadGooglePickerApi(): Promise<void> {
  if (gapiScriptPromise) return gapiScriptPromise;
  gapiScriptPromise = new Promise((resolve, reject) => {
    const win = window as unknown as { gapi?: GooglePickerGlobal; google?: GooglePickerBuilderNamespace };
    if (win.google?.picker) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.onload = () => {
      if (!win.gapi) {
        reject(new Error('تعذر تحميل Google Picker API.'));
        return;
      }
      win.gapi.load('picker', () => resolve());
    };
    script.onerror = () => reject(new Error('فشل تحميل سكربت Google Picker من apis.google.com.'));
    document.head.appendChild(script);
  });
  return gapiScriptPromise;
}

export async function openGooglePicker(): Promise<{ id: string; name: string; url?: string; mimeType?: string } | null> {
  const token = cachedAccessToken;
  if (!token) throw new WorkspaceUnauthorizedError();
  await loadGooglePickerApi();

  return new Promise((resolve) => {
    const win = window as unknown as { google: GooglePickerBuilderNamespace };
    const pickerOrigin =
      window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
        ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
        : window.location.origin;

    const builder = new win.google.picker.PickerBuilder() as {
      addView: (v: unknown) => typeof builder;
      setOAuthToken: (t: string) => typeof builder;
      setCallback: (cb: (data: { action: string; docs?: { id: string; name: string; url?: string; mimeType?: string }[] }) => void) => typeof builder;
      setOrigin: (o: string) => typeof builder;
      build: () => { setVisible: (v: boolean) => void };
    };

    const picker = builder
      .addView(win.google.picker.ViewId.DOCS)
      .setOAuthToken(token)
      .setOrigin(pickerOrigin)
      .setCallback((data) => {
        if (data.action === win.google.picker.Action.PICKED && data.docs && data.docs[0]) {
          resolve(data.docs[0]);
        } else if (data.action === 'cancel') {
          resolve(null);
        }
      })
      .build();

    picker.setVisible(true);
  });
}

// ---------------------------------------------------------------------------
// 2. Google Sheets (Always fetch sheet metadata tabs first)
// ---------------------------------------------------------------------------
export interface SheetTabSummary {
  spreadsheetId: string;
  title: string;
  sheetNames: string[];
  spreadsheetUrl?: string;
}

export async function getSpreadsheetMetadata(spreadsheetId: string): Promise<SheetTabSummary> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const data = await wsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  }>(`https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`);
  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl,
    title: data.properties?.title || 'جدول بيانات',
    sheetNames: (data.sheets ?? []).map((s) => s.properties?.title || 'Sheet1'),
  };
}

export async function readSheetValues(spreadsheetId: string, rangeA1: string): Promise<string[][]> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const safeRange = encodeURIComponent(rangeA1);
  const data = await wsFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${safeRange}`
  );
  return data.values ?? [];
}

export async function createGoogleSheetWithRows(
  title: string,
  sheetTabName: string,
  rows: (string | number)[][]
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  const created = await wsFetch<{ spreadsheetId: string; spreadsheetUrl: string }>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title, locale: 'ar_EG' },
        sheets: [{ properties: { title: sheetTabName, rightToLeft: true } }],
      }),
    }
  );
  const safeId = encodeURIComponent(created.spreadsheetId);
  const safeRange = encodeURIComponent(`${sheetTabName}!A1`);
  await wsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${safeRange}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ values: rows }),
    }
  );
  return created;
}

// ---------------------------------------------------------------------------
// 3. Google Docs
// ---------------------------------------------------------------------------
export async function createGoogleDocWithContent(
  title: string,
  bodyText: string
): Promise<{ documentId: string; title: string; url: string }> {
  const created = await wsFetch<{ documentId: string; title: string }>(
    'https://docs.googleapis.com/v1/documents',
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    }
  );
  const safeId = encodeURIComponent(created.documentId);
  if (bodyText.trim()) {
    await wsFetch(`https://docs.googleapis.com/v1/documents/${safeId}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: bodyText,
            },
          },
        ],
      }),
    });
  }
  return {
    documentId: created.documentId,
    title: created.title,
    url: `https://docs.google.com/document/d/${created.documentId}/edit`,
  };
}

// ---------------------------------------------------------------------------
// 4. Google Slides
// ---------------------------------------------------------------------------
export async function createGoogleSlidesDeck(
  title: string,
  slideSections: { heading: string; body: string }[]
): Promise<{ presentationId: string; title: string; url: string }> {
  const created = await wsFetch<{ presentationId: string; title: string }>(
    'https://slides.googleapis.com/v1/presentations',
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    }
  );
  const safeId = encodeURIComponent(created.presentationId);
  const requests: Record<string, unknown>[] = [];
  slideSections.slice(0, 8).forEach((sec, idx) => {
    const slideId = `slide_prep_${idx}`;
    const titleBoxId = `title_box_${idx}`;
    const bodyBoxId = `body_box_${idx}`;
    requests.push({
      createSlide: {
        objectId: slideId,
        slideLayoutReference: { predefinedLayout: 'TITLE_AND_BODY' },
        placeholderIdMappings: [
          { layoutPlaceholder: { type: 'TITLE', index: 0 }, objectId: titleBoxId },
          { layoutPlaceholder: { type: 'BODY', index: 0 }, objectId: bodyBoxId },
        ],
      },
    });
    requests.push({ insertText: { objectId: titleBoxId, text: sec.heading } });
    requests.push({ insertText: { objectId: bodyBoxId, text: sec.body } });
  });

  if (requests.length > 0) {
    await wsFetch(`https://slides.googleapis.com/v1/presentations/${safeId}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({ requests }),
    });
  }

  return {
    presentationId: created.presentationId,
    title: created.title,
    url: `https://docs.google.com/presentation/d/${created.presentationId}/edit`,
  };
}

// ---------------------------------------------------------------------------
// 5. Google Forms (URL-encode formId always)
// ---------------------------------------------------------------------------
export async function createGoogleFormQuiz(
  title: string,
  questions: { prompt: string; options?: string[] }[]
): Promise<{ formId: string; responderUri: string; editUrl: string }> {
  const created = await wsFetch<{ formId: string; responderUri?: string }>(
    'https://forms.googleapis.com/v1/forms',
    {
      method: 'POST',
      body: JSON.stringify({
        info: { title, documentTitle: title },
      }),
    }
  );

  const safeFormId = encodeURIComponent(created.formId.trim());
  const requests = questions.slice(0, 15).map((q, index) => {
    const hasChoices = q.options && q.options.length > 1;
    return {
      createItem: {
        item: {
          title: q.prompt,
          questionItem: {
            question: {
              required: true,
              ...(hasChoices
                ? {
                    choiceQuestion: {
                      type: 'RADIO',
                      options: q.options!.map((opt) => ({ value: opt })),
                    },
                  }
                : { textQuestion: { paragraph: true } }),
            },
          },
        },
        location: { index },
      },
    };
  });

  if (requests.length > 0) {
    await wsFetch(`https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({ requests }),
    });
  }

  return {
    formId: created.formId,
    responderUri: created.responderUri || `https://docs.google.com/forms/d/${created.formId}/viewform`,
    editUrl: `https://docs.google.com/forms/d/${created.formId}/edit`,
  };
}

export async function getGoogleFormResponsesCount(formId: string): Promise<number> {
  const safeFormId = encodeURIComponent(formId.trim());
  const data = await wsFetch<{ responses?: unknown[] }>(
    `https://forms.googleapis.com/v1/forms/${safeFormId}/responses`
  );
  return data.responses?.length ?? 0;
}

// ---------------------------------------------------------------------------
// 6. Gmail (Read recent messages & Send UTF-8 MIME email)
// ---------------------------------------------------------------------------
export interface GmailMessageSummary {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export async function listRecentGmailMessages(maxResults = 10): Promise<GmailMessageSummary[]> {
  const list = await wsFetch<{ messages?: { id: string }[] }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`
  );
  const ids = (list.messages ?? []).slice(0, maxResults);
  const details = await Promise.all(
    ids.map(async (m) => {
      const safeId = encodeURIComponent(m.id);
      const msg = await wsFetch<{
        id: string;
        snippet?: string;
        payload?: { headers?: { name: string; value: string }[] };
      }>(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${safeId}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`);
      const headers = msg.payload?.headers ?? [];
      const getH = (n: string) => headers.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value || '';
      return {
        id: msg.id,
        subject: getH('Subject') || '(بدون عنوان)',
        from: getH('From') || '—',
        date: getH('Date') || '',
        snippet: msg.snippet || '',
      };
    })
  );
  return details;
}

function toBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeRfc2047Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

export async function sendGmailMessage(to: string, subject: string, bodyText: string): Promise<{ id: string }> {
  const mime = [
    `To: ${to.trim()}`,
    `Subject: ${encodeRfc2047Utf8(subject.trim())}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    bodyText,
  ].join('\r\n');

  return wsFetch<{ id: string }>('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    body: JSON.stringify({ raw: toBase64UrlUtf8(mime) }),
  });
}

// ---------------------------------------------------------------------------
// 7. Google Calendar
// ---------------------------------------------------------------------------
export interface CalendarEventItem {
  id: string;
  summary: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  htmlLink?: string;
}

export async function listUpcomingCalendarEvents(maxResults = 12): Promise<CalendarEventItem[]> {
  const timeMin = new Date().toISOString();
  const params = new URLSearchParams({
    timeMin,
    maxResults: String(maxResults),
    singleEvents: 'true',
    orderBy: 'startTime',
  });
  const data = await wsFetch<{ items?: CalendarEventItem[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`
  );
  return data.items ?? [];
}

export async function createCalendarLessonEvent(input: {
  summary: string;
  description: string;
  startIso: string;
  endIso: string;
}): Promise<CalendarEventItem> {
  return wsFetch<CalendarEventItem>('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    body: JSON.stringify({
      summary: input.summary,
      description: input.description,
      start: { dateTime: input.startIso, timeZone: 'Asia/Aden' },
      end: { dateTime: input.endIso, timeZone: 'Asia/Aden' },
    }),
  });
}

// ---------------------------------------------------------------------------
// 8. Google Contacts (People API)
// ---------------------------------------------------------------------------
export interface ContactEntry {
  resourceName: string;
  displayName: string;
  email?: string;
  phone?: string;
}

export async function listGoogleContacts(pageSize = 25): Promise<ContactEntry[]> {
  const params = new URLSearchParams({
    personFields: 'names,emailAddresses,phoneNumbers',
    pageSize: String(pageSize),
  });
  const data = await wsFetch<{
    connections?: {
      resourceName: string;
      names?: { displayName?: string }[];
      emailAddresses?: { value?: string }[];
      phoneNumbers?: { value?: string }[];
    }[];
  }>(`https://people.googleapis.com/v1/people/me/connections?${params.toString()}`);

  return (data.connections ?? []).map((c) => ({
    resourceName: c.resourceName,
    displayName: c.names?.[0]?.displayName || 'بدون اسم',
    email: c.emailAddresses?.[0]?.value,
    phone: c.phoneNumbers?.[0]?.value,
  }));
}

export async function createGoogleContact(input: {
  givenName: string;
  email?: string;
  phone?: string;
}): Promise<ContactEntry> {
  const created = await wsFetch<{
    resourceName: string;
    names?: { displayName?: string }[];
    emailAddresses?: { value?: string }[];
    phoneNumbers?: { value?: string }[];
  }>('https://people.googleapis.com/v1/people:createContact', {
    method: 'POST',
    body: JSON.stringify({
      names: [{ givenName: input.givenName.trim() }],
      emailAddresses: input.email?.trim() ? [{ value: input.email.trim() }] : undefined,
      phoneNumbers: input.phone?.trim() ? [{ value: input.phone.trim() }] : undefined,
    }),
  });
  return {
    resourceName: created.resourceName,
    displayName: created.names?.[0]?.displayName || input.givenName,
    email: created.emailAddresses?.[0]?.value,
    phone: created.phoneNumbers?.[0]?.value,
  };
}

// ---------------------------------------------------------------------------
// 9. Google Keep (Enterprise Workspace Domain-Wide Delegation API)
// ---------------------------------------------------------------------------
export async function listKeepNotesIfEnterprise(): Promise<{
  supported: boolean;
  notes: { name: string; title?: string }[];
  notice: string;
}> {
  try {
    const data = await wsFetch<{ notes?: { name: string; title?: string }[] }>(
      'https://keep.googleapis.com/v1/notes'
    );
    return {
      supported: true,
      notes: data.notes ?? [],
      notice: 'تم جلب ملاحظات Google Keep المؤسسية بنجاح.',
    };
  } catch {
    return {
      supported: false,
      notes: [],
      notice:
        'تنويه Google Keep: واجهة keep.googleapis.com مقصورة من Google على حسابات المؤسسات (Enterprise) المفعّل فيها تفويض النطاق، ولا تسمح بها حسابات Gmail الفردية. يمكنك حفظ ملاحظاتك فوراً إلى Google Docs أو Google Drive من نفس الشاشة.',
    };
  }
}
