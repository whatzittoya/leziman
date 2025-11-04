"use server";

import { copyFile } from "@/lib/google/google-drive";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

export interface CopyFileParams {
  sourceFileId: string;
  sourceFileName: string;
  targetQuestionId: string;
  newFileName: string;
  year: number;
  userId: string;
}

export interface CopyFileResult {
  fileId: string;
  fileName: string;
  parentFolderId: string;
  webViewLink: string;
}

export async function copyFileToQuestion(
  params: CopyFileParams
): Promise<CopyFileResult> {
  const { sourceFileId, sourceFileName, targetQuestionId, newFileName, year, userId } = params;

  if (!sourceFileId || !targetQuestionId || !newFileName || !year || !userId) {
    throw new Error("Missing required fields");
  }

  // First, get the target folder info from Convex
  const folderInfo = await convex.mutation(api.lke.prepareFileCopy, {
    targetQuestionId: targetQuestionId as Id<"questions">,
    year,
  });

  if (!folderInfo || !folderInfo.folderId) {
    throw new Error("Target question folder not found. Please upload a file to the target question first to create its folder structure.");
  }

  // Copy file in Google Drive
  const copyResult = await copyFile(
    sourceFileId,
    newFileName,
    folderInfo.folderId
  );

  // Update DB with the copied file
  await convex.mutation(api.lke.finalizeFileCopy, {
    sourceFileId,
    sourceFileName,
    targetQuestionId: targetQuestionId as Id<"questions">,
    newFileId: copyResult.fileId,
    newFileName,
    newWebViewLink: copyResult.webViewLink,
    newFolderId: folderInfo.folderId,
    year,
    userId: userId as Id<"users">,
  });

  return {
    fileId: copyResult.fileId,
    fileName: newFileName,
    parentFolderId: folderInfo.folderId,
    webViewLink: copyResult.webViewLink,
  };
}

