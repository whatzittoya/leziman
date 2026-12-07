/** Google Drive listing + download via the service account (GOOGLE_SVC). */
import { google, type drive_v3 } from "googleapis";

export type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  md5?: string;
  size?: number;
  modifiedTime?: string;
  /** Folder names from the import root down to the file's folder (root included). */
  folders: string[];
};

const FOLDER = "application/vnd.google-apps.folder";
const SHORTCUT = "application/vnd.google-apps.shortcut";

/** Google-native files are exported to a real format. */
export const EXPORTS: Record<string, { mime: string; ext: string }> = {
  "application/vnd.google-apps.document": { mime: "application/pdf", ext: "pdf" },
  "application/vnd.google-apps.presentation": { mime: "application/pdf", ext: "pdf" },
  "application/vnd.google-apps.drawing": { mime: "application/pdf", ext: "pdf" },
  "application/vnd.google-apps.spreadsheet": {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ext: "xlsx",
  },
};

const JUNK = /^(\.ds_store|desktop\.ini|thumbs\.db|\.~lock.*|~\$.*)$/i;

export function driveClient(): drive_v3.Drive {
  const raw = process.env.GOOGLE_SVC;
  if (!raw) throw new Error("GOOGLE_SVC is not set");
  const creds = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  const auth = new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });
  return google.drive({ version: "v3", auth });
}

async function listChildren(drive: drive_v3.Drive, folderId: string) {
  const out: drive_v3.Schema$File[] = [];
  let pageToken: string | undefined;
  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "nextPageToken, files(id, name, mimeType, md5Checksum, size, modifiedTime, shortcutDetails)",
      pageSize: 1000,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    out.push(...(res.data.files ?? []));
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return out;
}

/** Walks a folder tree breadth-first and returns every importable file. */
export async function walkFolder(drive: drive_v3.Drive, rootId: string): Promise<{ rootName: string; files: DriveFile[] }> {
  const root = await drive.files.get({ fileId: rootId, fields: "id, name, mimeType", supportsAllDrives: true });
  if (root.data.mimeType !== FOLDER) throw new Error(`${rootId} is not a folder`);
  const rootName = root.data.name ?? rootId;

  const files: DriveFile[] = [];
  const seenFolders = new Set<string>();
  const queue: { id: string; folders: string[] }[] = [{ id: rootId, folders: [rootName] }];
  while (queue.length) {
    const { id, folders } = queue.shift()!;
    if (seenFolders.has(id)) continue;
    seenFolders.add(id);
    for (const f of await listChildren(drive, id)) {
      let { id: fid, mimeType } = f;
      const name = f.name ?? "untitled";
      if (mimeType === SHORTCUT && f.shortcutDetails?.targetId) {
        fid = f.shortcutDetails.targetId;
        mimeType = f.shortcutDetails.targetMimeType ?? mimeType;
      }
      if (!fid || !mimeType) continue;
      if (mimeType === FOLDER) {
        queue.push({ id: fid, folders: [...folders, name] });
        continue;
      }
      if (JUNK.test(name)) continue;
      if (mimeType.startsWith("application/vnd.google-apps.") && !EXPORTS[mimeType]) continue; // forms, sites…
      files.push({
        id: fid,
        name,
        mimeType,
        md5: f.md5Checksum ?? undefined,
        size: f.size ? Number(f.size) : undefined,
        modifiedTime: f.modifiedTime ?? undefined,
        folders,
      });
    }
  }
  return { rootName, files };
}

/** Downloads (or exports) a file's bytes. */
export async function downloadFile(drive: drive_v3.Drive, file: DriveFile): Promise<{ data: Buffer; mime: string; ext?: string }> {
  const exp = EXPORTS[file.mimeType];
  if (exp) {
    const res = await drive.files.export({ fileId: file.id, mimeType: exp.mime }, { responseType: "arraybuffer" });
    return { data: Buffer.from(res.data as ArrayBuffer), mime: exp.mime, ext: exp.ext };
  }
  const res = await drive.files.get(
    { fileId: file.id, alt: "media", supportsAllDrives: true },
    { responseType: "arraybuffer" },
  );
  return { data: Buffer.from(res.data as ArrayBuffer), mime: file.mimeType };
}
