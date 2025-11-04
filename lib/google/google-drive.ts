"use server"

import { google } from "googleapis"
import { Readable } from "stream"
import { getCredential } from "./credentials";


const driveId = process.env.NEXT_PUBLIC_SHARED_DRIVE_ID;
// This function uploads a file to Google Drive using the service account credentials



const initDrive = async () => {
  const credentials = await getCredential();

  // Create a new JWT client using the service account credentials
  const auth = new google.auth.JWT({
    email: credentials?.client_email || "",
    key: credentials?.private_key || "",
    scopes: ["https://www.googleapis.com/auth/drive.file"],
  })

  // Create the Google Drive client
  const drive = google.drive({ version: "v3", auth })
  return drive
}

export const coreUpload = async (nameofFile: string, file: File, folderId: string) => {
  // Check file size (limit to 10MB for safety)
  const maxSize = 10 * 1024 * 1024; // 10MB
  if (file.size > maxSize) {
    throw new Error(`File size (${(file.size / 1024 / 1024).toFixed(2)}MB) exceeds the maximum allowed size of 10MB`);
  }

  // Get the file data as an ArrayBuffer
  const arrayBuffer = await file.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  // Create a readable stream from the buffer
  const fileStream = new Readable()
  fileStream.push(buffer)
  fileStream.push(null) // Signal the end of the stream
  const drive = await initDrive()
  // Upload the file to Google Drive
  const response = await drive.files.create({
    requestBody: {
      name: nameofFile,
      mimeType: file.type || "application/octet-stream",
      parents: [folderId],
      driveId: folderId,
    },
    media: {
      mimeType: file.type || "application/octet-stream",
      body: fileStream,
    },
    fields: "id, webViewLink",
  })
  return response
}

export async function uploadFileFolderID(file: File, folderId: string, nameFile?: string): Promise<{ fileId: string; parentFolderId: string; webViewLink: string }> {

  const nameofFile = nameFile ? `${nameFile}-${new Date().toISOString().replace(/[:.]/g, '-')}` : file.name
  // const response = await coreUpload(nameofFile, file, folderId)

  // if (!response.data.id) {
  //   throw new Error("Failed to upload file to Google Drive")
  // }
  try {
    const response = await coreUpload(nameofFile, file, folderId)

    if (!response.data.id) {
      throw new Error("Failed to upload file to Google Drive")
    }
    return {
      fileId: response.data.id,
      parentFolderId: folderId,
      webViewLink: response.data.webViewLink || "",
    }
  } catch (error) {
    console.error("Error uploading file to Google Drive:", error)
    throw new Error(
      error instanceof Error
        ? `Failed to upload to Google Drive: ${error.message}`
        : "Failed to upload to Google Drive",
    )
  }

}

export async function uploadFileToDrive(file: File, document: string, subfolder?: string, nameFile?: string): Promise<{ fileId: string; parentFolderId: string; webViewLink: string }> {
  // Determine the folder ID based on the document type
  let folderId = driveId
  if (!folderId) {
    throw new Error("Folder ID is not defined for the document type");
  }
  try {

    const nameofFile = nameFile ? `${nameFile}-${new Date().toISOString().replace(/[:.]/g, '-')}` : file.name

    if (subfolder) {
      const subfolderParts = subfolder.split('/')
      let currentFolderId = folderId
      for (const part of subfolderParts) {
        const subfolderId = await createFolder(part, currentFolderId)
        currentFolderId = subfolderId.folderId
      }

      folderId = currentFolderId
      // const subfolderId = await createFolder(subfolder, folderId)
      // folderId = subfolderId.folderId
    }

    const response = await coreUpload(nameofFile, file, folderId)

    if (!response.data.id) {
      throw new Error("Failed to upload file to Google Drive")
    }

    return {
      fileId: response.data.id,
      parentFolderId: folderId,
      webViewLink: response.data.webViewLink || "",
    }
  } catch (error) {
    console.error("Error uploading file to Google Drive:", error)
    throw new Error(
      error instanceof Error
        ? `Failed to upload to Google Drive: ${error.message}`
        : "Failed to upload to Google Drive",
    )
  }
}

export async function createFolder(folderName: string, parentFolderId: string): Promise<{ folderId: string; webViewLink: string }> {
  try {
    // Load the service account credentials
    const credentials = await getCredential();

    // Create a new JWT client using the service account credentials
    const auth = new google.auth.JWT({
      email: credentials.client_email,
      key: credentials.private_key,
      scopes: ['https://www.googleapis.com/auth/drive.file'],
    });
    // Check if folder already exists
    const drive = google.drive({ version: 'v3', auth });
    try {
      const response = await drive.files.list({
        q: `name='${folderName}' and '${parentFolderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
        fields: 'files(id, webViewLink)',
      });

      if (response.data.files && response.data.files.length > 0) {
        return {
          folderId: response.data.files[0].id!,
          webViewLink: response.data.files[0].webViewLink || '',
        };
      }
    } catch (error) {
      console.error('Error checking folder existence:', error);
    }

    // Set up the folder metadata
    const fileMetadata = {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentFolderId && { parents: [parentFolderId] }),
      driveId: parentFolderId,
    };

    // Create the folder
    const response = await drive.files.create({
      requestBody: fileMetadata,
      fields: 'id, webViewLink',
    });

    if (!response.data.id) {
      throw new Error('Failed to create folder in Google Drive');
    }

    // Set folder permissions to anyone with the link can view
    await drive.permissions.create({
      fileId: response.data.id,
      requestBody: {
        role: 'reader',
        type: 'anyone',
      },
    });

    return {
      folderId: response.data.id,
      webViewLink: response.data.webViewLink || '',
    };
  } catch (error) {
    console.error('Error creating folder in Google Drive:', error);
    throw new Error(
      error instanceof Error
        ? `Failed to create folder in Google Drive: ${error.message}`
        : 'Failed to create folder in Google Drive'
    );
  }
}

export async function getDownloadLink(fileId: string): Promise<string> {
  try {
    const credentials = await getCredential();
    const auth = new google.auth.JWT({
      email: credentials.client_email,
      key: credentials.private_key,
      scopes: ['https://www.googleapis.com/auth/drive.file'],
    });

    const drive = google.drive({ version: 'v3', auth });
    // Get file metadata to check if it exists and get its name
    const file = await drive.files.get({
      fileId,
      fields: 'name, mimeType',
    });

    if (!file.data) {
      throw new Error('File not found');
    }

    // Generate a direct download link
    return `https://drive.google.com/uc?export=download&id=${fileId}`;
  } catch (error) {
    console.error('Error getting download link:', error);
    throw new Error(
      error instanceof Error
        ? `Failed to get download link: ${error.message}`
        : 'Failed to get download link'
    );
  }
}

// Create nested folder structure
export async function createNestedFolders(
  path: string,
  rootFolderId: string
): Promise<{ folderId: string; webViewLink: string }> {
  const pathParts = path.split('/');
  let currentFolderId = rootFolderId;

  for (const part of pathParts) {
    const result = await createFolder(part, currentFolderId);
    currentFolderId = result.folderId;
  }

  return { folderId: currentFolderId, webViewLink: '' };
}

// Upload file to specific path with nested folder creation
export async function uploadFileToPath(
  file: File,
  folderPath: string,
  filename: string
): Promise<{ fileId: string; fileName: string; parentFolderId: string; webViewLink: string }> {
  const rootFolderId = driveId;
  if (!rootFolderId) {
    throw new Error('NEXT_PUBLIC_SHARED_DRIVE_ID is not defined');
  }

  try {
    // Create nested folders
    const { folderId } = await createNestedFolders(folderPath, rootFolderId);

    // Upload file to the created folder
    const response = await coreUpload(filename, file, folderId);

    if (!response.data.id) {
      throw new Error('Failed to upload file to Google Drive');
    }

    return {
      fileId: response.data.id,
      fileName: filename,
      parentFolderId: folderId,
      webViewLink: response.data.webViewLink || '',
    };
  } catch (error) {
    console.error('Error uploading file to path:', error);
    throw new Error(
      error instanceof Error
        ? `Failed to upload to Google Drive: ${error.message}`
        : 'Failed to upload to Google Drive'
    );
  }
}

// Delete file from Google Drive
export async function deleteFile(fileId: string): Promise<void> {
  try {
    const credentials = await getCredential();
    const auth = new google.auth.JWT({
      email: credentials.client_email,
      key: credentials.private_key,
      scopes: ['https://www.googleapis.com/auth/drive.file'],
    });

    const drive = google.drive({ version: 'v3', auth });

    // Delete the file (this permanently deletes it, not just moves to trash)
    await drive.files.delete({
      fileId,
    });
  } catch (error) {
    console.error('Error deleting file from Google Drive:', error);
    throw new Error(
      error instanceof Error
        ? `Failed to delete file from Google Drive: ${error.message}`
        : 'Failed to delete file from Google Drive'
    );
  }
}

// Copy file in Google Drive to a new location
export async function copyFile(
  fileId: string,
  newName: string,
  targetFolderId: string
): Promise<{ fileId: string; webViewLink: string }> {
  try {
    const credentials = await getCredential();
    const auth = new google.auth.JWT({
      email: credentials.client_email,
      key: credentials.private_key,
      scopes: ['https://www.googleapis.com/auth/drive'],
    });

    const drive = google.drive({ version: 'v3', auth });

    // Copy the file
    const response = await drive.files.copy({
      fileId,
      requestBody: {
        name: newName,
        parents: [targetFolderId],
      },
      fields: 'id, webViewLink',
      supportsAllDrives: true,
    });

    if (!response.data.id) {
      throw new Error('Failed to copy file in Google Drive');
    }

    // Set permissions to anyone with the link can view
    await drive.permissions.create({
      fileId: response.data.id,
      requestBody: {
        role: 'reader',
        type: 'anyone',
      },
      supportsAllDrives: true,
    });

    return {
      fileId: response.data.id,
      webViewLink: response.data.webViewLink || '',
    };
  } catch (error) {
    console.error('Error copying file in Google Drive:', error);
    throw new Error(
      error instanceof Error
        ? `Failed to copy file in Google Drive: ${error.message}`
        : 'Failed to copy file in Google Drive'
    );
  }
}


