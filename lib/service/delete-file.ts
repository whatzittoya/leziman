"use server";

import { deleteFile } from "@/lib/google/google-drive";

export interface DeleteFileParams {
  fileId: string;
}

export async function deleteFileFromDrive(params: DeleteFileParams): Promise<void> {
  const { fileId } = params;

  if (!fileId) {
    throw new Error("File ID is required");
  }

  await deleteFile(fileId);
}




