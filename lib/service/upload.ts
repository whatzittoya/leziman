"use server";

import { createFolder, coreUpload } from "@/lib/google/google-drive";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

export interface UploadFileParams {
  file: File;
  folderPath: string;
  filename: string;
  year: number;
  type: "pemenuhan" | "reform" | null;
  areaId?: string | null;
  sectionId?: string | null;
  questionId?: string | null;
}

export interface UploadFileResult {
  fileId: string;
  fileName: string;
  parentFolderId: string;
  webViewLink: string;
}

export async function uploadFileWithFolders(
  params: UploadFileParams
): Promise<UploadFileResult> {
  const { file, folderPath, filename, year, type, areaId, sectionId, questionId } = params;

  if (!file || !folderPath || !filename || !year) {
    throw new Error("Missing required fields");
  }

  const rootFolderId = process.env.NEXT_PUBLIC_SHARED_DRIVE_ID;
  if (!rootFolderId) {
    throw new Error("NEXT_PUBLIC_SHARED_DRIVE_ID is not defined");
  }

  // Create nested folders and save to database
  const pathParts = folderPath.split("/");
  let currentParentId = rootFolderId;

  // Helper function to check existing folder in Convex (source of truth)
  // Hierarchy: year → type → area → section → question (levels 0-4)
  const getExistingFolderFromConvex = async (level: number): Promise<{ folderId: string; webViewLink: string; baseRootFolderId: string | null } | null> => {
    // Level 0: Year folder - check by folderName matching the year and all nulls
    if (level === 0) {
      const yearFolderName = pathParts[0];
      const existing = await convex.query(api.lke.getFolderByYear, {
        year,
        folderName: yearFolderName
      });
      if (existing) {
        return {
          folderId: existing.folderId,
          webViewLink: existing.webViewLink,
          baseRootFolderId: existing.baseRootFolderId
        };
      }
    }
    // Level 1: Type folder (pemenuhan/reform)
    else if (level === 1 && type) {
      const existing = await convex.query(api.lke.getFolderByType, { type, year });
      if (existing) {
        return {
          folderId: existing.folderId,
          webViewLink: existing.webViewLink,
          baseRootFolderId: existing.baseRootFolderId
        };
      }
    }
    // Level 2: Area folder
    else if (level === 2 && areaId) {
      const existing = await convex.query(api.lke.getFolderByArea, {
        areaId: areaId as Id<"areas">,
        year
      });
      if (existing) {
        return {
          folderId: existing.folderId,
          webViewLink: existing.webViewLink,
          baseRootFolderId: existing.baseRootFolderId
        };
      }
    }
    // Level 3: Section folder
    else if (level === 3 && sectionId) {
      const existing = await convex.query(api.lke.getFolderBySection, {
        sectionId: sectionId as Id<"sections">,
        year
      });
      if (existing) {
        return {
          folderId: existing.folderId,
          webViewLink: existing.webViewLink,
          baseRootFolderId: existing.baseRootFolderId
        };
      }
    }
    // Level 4: Question folder
    else if (level === 4 && questionId) {
      const existing = await convex.query(api.lke.getFolderByQuestion, {
        questionId: questionId as Id<"questions">,
        year
      });
      if (existing) {
        return {
          folderId: existing.folderId,
          webViewLink: existing.webViewLink,
          baseRootFolderId: existing.baseRootFolderId
        };
      }
    }
    return null;
  };

  // Store year folder ID as base root folder
  let baseRootFolderId: string | null = null;

  // Create and save each folder level following hierarchy: year → type → area → section → question
  // pathParts structure: [year, type, area, section, question]
  for (let i = 0; i < pathParts.length; i++) {
    const part = pathParts[i];
    let folderInfo: { folderId: string; webViewLink: string };

    // Check Convex first (source of truth) - if folder exists, use it
    const existingFolder = await getExistingFolderFromConvex(i);

    if (existingFolder) {
      // Folder exists in Convex - use it (don't create new one in Drive)
      folderInfo = {
        folderId: existingFolder.folderId,
        webViewLink: existingFolder.webViewLink
      };
      // If this is the year folder (level 0), set it as base root folder
      if (i === 0) {
        baseRootFolderId = existingFolder.baseRootFolderId || existingFolder.folderId;
      } else if (existingFolder.baseRootFolderId) {
        // Use the baseRootFolderId from existing folder
        baseRootFolderId = existingFolder.baseRootFolderId;
      }
      // IMPORTANT: Update currentParentId before continuing to next iteration
      // This ensures we use the existing folder as parent for any nested folders
      currentParentId = folderInfo.folderId;
      continue; // Skip the rest and go to next folder level
    } else {
      // Folder doesn't exist in Convex - create in Drive first, then save to Convex
      folderInfo = await createFolder(part, currentParentId);

      // If this is the year folder (level 0), set it as base root folder
      if (i === 0) {
        baseRootFolderId = folderInfo.folderId;
      }

      // Prepare folder data for Convex following hierarchy
      const folderData: {
        year: number;
        type: "pemenuhan" | "reform" | null;
        areaId: Id<"areas"> | null;
        sectionId: Id<"sections"> | null;
        questionId: Id<"questions"> | null;
        folderId: string;
        folderName: string;
        webViewLink: string;
        baseRootFolderId: string | null;
      } = {
        year,
        type: null,
        areaId: null,
        sectionId: null,
        questionId: null,
        folderId: folderInfo.folderId,
        folderName: part, // Store folder name instead of full path
        webViewLink: folderInfo.webViewLink || "",
        baseRootFolderId: baseRootFolderId, // Use the year folder ID as base root
      };

      // Set relationships based on hierarchy level
      // i === 0: year (not stored, just part of path)
      // i === 1: type (pemenuhan/reform)
      if (i === 1 && type) {
        folderData.type = type;
      }
      // i === 2: area
      else if (i === 2 && areaId) {
        folderData.type = type || null;
        folderData.areaId = areaId as Id<"areas">;
      }
      // i === 3: section
      else if (i === 3 && sectionId) {
        folderData.type = type || null;
        folderData.areaId = areaId as Id<"areas"> | null;
        folderData.sectionId = sectionId as Id<"sections">;
      }
      // i === 4: question
      else if (i === 4 && questionId) {
        folderData.type = type || null;
        folderData.areaId = areaId as Id<"areas"> | null;
        folderData.sectionId = sectionId as Id<"sections"> | null;
        folderData.questionId = questionId as Id<"questions">;
      }

      // Save to Convex (will check and create if not exists)
      const result = await convex.mutation(api.lke.getOrCreateFolder, folderData);
      // Use result from Convex (might return existing if race condition)
      if (result) {
        folderInfo = result;
      }
    }

    currentParentId = folderInfo.folderId;
  }

  // Upload file to the final folder
  const response = await coreUpload(filename, file, currentParentId);

  if (!response.data.id) {
    throw new Error("Failed to upload file to Google Drive");
  }

  return {
    fileId: response.data.id,
    fileName: filename,
    parentFolderId: currentParentId,
    webViewLink: response.data.webViewLink || "",
  };
}


