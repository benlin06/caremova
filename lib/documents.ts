import * as DocumentPicker from 'expo-document-picker';
import { File as FsFile } from 'expo-file-system';

// Kept in lockstep with the bucket's own file_size_limit and
// allowed_mime_types (20260811030000_patient_document.sql). The server is
// what enforces these — anyone holding the anon key can call the storage API
// without going through this file — but a 12MB scan should be refused with a
// sentence, not with a 413 from a host the user has never heard of.
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export const MAX_DOCUMENT_LABEL = '10MB';

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/heic',
  'image/heif',
];

// What the picker itself offers. Wider than the list above on purpose:
// 'image/*' is the only way to get a usable photo picker on Android, and
// anything it lets through that the list doesn't is caught below.
const PICKER_TYPES = ['application/pdf', 'image/*'];

// iOS hands back a uri with no mimeType often enough that extension-sniffing
// is the fallback rather than an edge case.
const EXTENSION_MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

export type PickedDocument = {
  name: string;
  mimeType: string;
  size: number | null;
  uri: string;
  // Web only: the picker hands back a real File, which can go straight to
  // the storage client without being read into memory first.
  file?: File;
};

function extensionMimeType(name: string): string | null {
  const extension = name.split('.').pop()?.toLowerCase();
  return (extension && EXTENSION_MIME_TYPES[extension]) || null;
}

export function formatFileSize(bytes: number | null): string | null {
  if (bytes == null) return null;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

// An object key that is safe to put in a URL and still recognisable in a
// storage browser. The display name is stored separately (patient_document.
// name), so nothing here has to round-trip back to what the user typed.
export function storageKey(patientId: string, fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const stem = (dot > 0 ? fileName.slice(0, dot) : fileName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const extension = (dot > 0 ? fileName.slice(dot + 1) : '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8);
  // Collisions would surface as an error rather than an overwrite (the
  // bucket has no update policy, and storage_path is unique), so this only
  // has to be good enough to keep two uploads of "scan.pdf" apart.
  const unique = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const base = stem || 'document';
  return `${patientId}/${unique}-${base}${extension ? `.${extension}` : ''}`;
}

// Opens the system picker and validates what comes back. Returns a null
// document with a null error when the user simply cancelled — the caller
// shouldn't show a toast for that.
export async function pickDocument(): Promise<{
  document: PickedDocument | null;
  error: string | null;
}> {
  const result = await DocumentPicker.getDocumentAsync({
    type: PICKER_TYPES,
    multiple: false,
    copyToCacheDirectory: true,
    // Web-only option: without this the picker also base64-encodes the file
    // into the result, a second copy of a 10MB scan that's thrown away —
    // `file` below is what actually gets uploaded.
    base64: false,
  });

  if (result.canceled || !result.assets?.length) return { document: null, error: null };

  const asset = result.assets[0];
  const name = asset.name?.trim() || 'document';
  const mimeType = asset.mimeType || extensionMimeType(name);

  if (!mimeType || !ALLOWED_DOCUMENT_MIME_TYPES.includes(mimeType)) {
    return { document: null, error: 'Only PDFs and images can be attached.' };
  }
  if (asset.size != null && asset.size > MAX_DOCUMENT_BYTES) {
    return {
      document: null,
      error: `That file is ${formatFileSize(asset.size)} — the limit is ${MAX_DOCUMENT_LABEL}.`,
    };
  }

  return {
    document: { name, mimeType, size: asset.size ?? null, uri: asset.uri, file: asset.file },
    error: null,
  };
}

// The bytes to hand the storage client. On web that's the File the picker
// already gave us; on native the file has to be read off disk first, and
// ArrayBuffer is the one body type React Native's fetch handles reliably
// (a Uint8Array or a fetch(uri) Blob both misbehave there).
export async function readDocumentBody(document: PickedDocument): Promise<Blob | ArrayBuffer> {
  if (document.file) return document.file;
  return new FsFile(document.uri).arrayBuffer();
}
