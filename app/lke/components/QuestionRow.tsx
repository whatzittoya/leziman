"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Plus,
  Trash2,
  Link as LinkIcon,
  FolderOpen,
  Loader2,
  Move,
} from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/app/contexts/AuthContext";
import { DocumentUploadDialog } from "./DocumentUploadDialog";
import { MoveFileDialog } from "./MoveFileDialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { deleteFileFromDrive } from "@/lib/service/delete-file";
import { generateKode, generateFolderPath } from "@/lib/utils/kode";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Question {
  _id: string;
  pertanyaan: string;
  penjelasan: string;
  kode: string;
  pilihan_jawaban: string;
}

interface QuestionRowProps {
  id?: string;
  question: Question;
  areaKode: number;
  areaName: string;
  areaId?: string;
  sectionKode: string;
  sectionName: string;
  sectionId?: string;
  type: "pemenuhan" | "reform";
  year: number;
  initialSubmission?: {
    _id: string;
    jawaban: string;
    keterangan: string;
    documents: Array<{
      fileId: string;
      fileName: string;
      webViewLink: string;
    }>;
  } | null;
}

export function QuestionRow({
  id,
  question,
  areaKode,
  areaName,
  areaId,
  sectionKode,
  sectionName,
  sectionId,
  type,
  year,
  initialSubmission,
}: QuestionRowProps) {
  const { user } = useAuth();
  const upsertSubmission = useMutation(api.lke.upsertSubmission);

  // Only use query as fallback if initialSubmission not provided
  const submission = useQuery(
    api.lke.getSubmission,
    initialSubmission === undefined && user
      ? {
          userId: user._id as Id<"users">,
          questionId: question._id as Id<"questions">,
          year,
        }
      : "skip"
  );

  const questionFolder = useQuery(
    api.lke.getFolderByQuestion,
    year
      ? {
          questionId: question._id as Id<"questions">,
          year,
        }
      : "skip"
  );

  // Use initialSubmission if provided, otherwise use query result
  const effectiveSubmission =
    initialSubmission !== undefined ? initialSubmission : submission;

  // Initialize state - use effective submission if available, otherwise empty
  const initialJawaban =
    effectiveSubmission !== undefined && effectiveSubmission !== null
      ? effectiveSubmission.jawaban || ""
      : "";
  const initialKeterangan =
    effectiveSubmission !== undefined && effectiveSubmission !== null
      ? effectiveSubmission.keterangan || ""
      : "";
  const initialDocuments =
    effectiveSubmission !== undefined && effectiveSubmission !== null
      ? effectiveSubmission.documents || []
      : [];

  const [jawaban, setJawaban] = useState(initialJawaban);
  const [keterangan, setKeterangan] = useState(initialKeterangan);
  const [documents, setDocuments] = useState<
    Array<{
      fileId: string;
      fileName: string;
      parentFolderId?: string;
      webViewLink: string;
    }>
  >(initialDocuments);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const isInitialized = useRef(false);
  const lastSyncedSubmissionId = useRef<string | null>(null);
  const isSavingRef = useRef(false);

  // Use refs to track current values for auto-save
  const jawabanRef = useRef(jawaban);
  const keteranganRef = useRef(keterangan);
  const documentsRef = useRef(documents);

  useEffect(() => {
    jawabanRef.current = jawaban;
    keteranganRef.current = keterangan;
    documentsRef.current = documents;
  }, [jawaban, keterangan, documents]);

  useEffect(() => {
    // Initialize when submission first loads
    if (effectiveSubmission !== undefined && !isInitialized.current) {
      if (effectiveSubmission) {
        setJawaban(effectiveSubmission.jawaban || "");
        setKeterangan(effectiveSubmission.keterangan || "");
        setDocuments(effectiveSubmission.documents || []);
        lastSyncedSubmissionId.current = effectiveSubmission._id;
      } else {
        // Submission is null, ensure state is empty
        setJawaban("");
        setKeterangan("");
        setDocuments([]);
        lastSyncedSubmissionId.current = null;
      }
      isInitialized.current = true;
    }
    // Update state when submission changes from server (e.g., from import or external update)
    else if (
      effectiveSubmission !== undefined &&
      isInitialized.current &&
      effectiveSubmission &&
      !isSavingRef.current
    ) {
      // Check if submission changed (new submission or different submission)
      const submissionChanged =
        !lastSyncedSubmissionId.current ||
        lastSyncedSubmissionId.current !== effectiveSubmission._id;

      // Also check if content changed even if ID is the same (update from import)
      const contentChanged =
        jawabanRef.current !== (effectiveSubmission.jawaban || "") ||
        keteranganRef.current !== (effectiveSubmission.keterangan || "") ||
        JSON.stringify(documentsRef.current) !==
          JSON.stringify(effectiveSubmission.documents || []);

      // Sync from server if submission changed or content changed (from external update)
      if (submissionChanged || contentChanged) {
        // Update state to match server
        setJawaban(effectiveSubmission.jawaban || "");
        setKeterangan(effectiveSubmission.keterangan || "");
        setDocuments(effectiveSubmission.documents || []);
        lastSyncedSubmissionId.current = effectiveSubmission._id;
      }
    }
    // Handle case where submission is null (no submission exists yet)
    else if (
      effectiveSubmission === null &&
      isInitialized.current &&
      !isSavingRef.current &&
      lastSyncedSubmissionId.current !== null
    ) {
      // Submission was deleted, reset to empty
      setJawaban("");
      setKeterangan("");
      setDocuments([]);
      lastSyncedSubmissionId.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSubmission, submission]);

  const handleSave = useCallback(async () => {
    if (!user) return;
    try {
      isSavingRef.current = true;
      const result = await upsertSubmission({
        userId: user._id as Id<"users">,
        questionId: question._id as Id<"questions">,
        year,
        jawaban: jawabanRef.current,
        keterangan: keteranganRef.current,
        documents: documentsRef.current.map(
          ({ fileId, fileName, webViewLink }) => ({
            fileId,
            fileName,
            webViewLink,
          })
        ),
      });
      // Update last synced ID after save
      // The result is an ID from the submission (either existing._id or newly created)
      if (result) {
        // Store the submission ID - result is already an ID
        lastSyncedSubmissionId.current = result as string;
      }
      // Small delay to ensure query refetch completes
      setTimeout(() => {
        isSavingRef.current = false;
      }, 100);
    } catch (error) {
      console.error("Failed to save submission:", error);
      isSavingRef.current = false;
    }
  }, [user, upsertSubmission, question._id, year]);

  const handleAddDocument = (file: {
    fileId: string;
    fileName: string;
    parentFolderId?: string;
    webViewLink: string;
  }) => {
    setDocuments([...documents, file]);
  };

  const handleRemoveDocument = (fileId: string) => {
    setFileToDelete(fileId);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (fileToDelete) {
      try {
        setIsDeleting(true);
        // Delete file from Google Drive
        await deleteFileFromDrive({ fileId: fileToDelete });

        // Remove from local state
        setDocuments(documents.filter((doc) => doc.fileId !== fileToDelete));
        setFileToDelete(null);
        setDeleteDialogOpen(false);
      } catch (error) {
        console.error("Failed to delete file:", error);
        alert(error instanceof Error ? error.message : "Failed to delete file");
      } finally {
        setIsDeleting(false);
      }
    }
  };

  useEffect(() => {
    // Only auto-save after initialization is complete
    if (!isInitialized.current) return;

    const timeoutId = setTimeout(() => {
      if (
        jawabanRef.current ||
        keteranganRef.current ||
        documentsRef.current.length > 0
      ) {
        handleSave();
      }
    }, 1000);
    return () => clearTimeout(timeoutId);
  }, [jawaban, keterangan, documents, handleSave]);

  const folderPath = generateFolderPath(
    year,
    type,
    areaKode,
    areaName,
    sectionKode,
    sectionName,
    question.kode,
    question.pertanyaan
  );
  const kode = generateKode(type, areaKode, sectionKode, question.kode);

  return (
    <tr id={id} className="border-b border-zinc-200 hover:bg-zinc-50 bg-white">
      <td className="p-4 sticky left-0 bg-white z-10 min-w-[250px] border-r border-zinc-200 align-top">
        <div className="flex items-start gap-2">
          <p className="font-medium text-black flex-1">
            <span className="text-blue-600 font-semibold mr-2">
              {question.kode}
            </span>
            {question.pertanyaan}
          </p>
          {questionFolder?.webViewLink && (
            <a
              href={questionFolder.webViewLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:text-blue-800 mt-1 shrink-0"
              title="Open folder"
            >
              <FolderOpen className="w-4 h-4" />
            </a>
          )}
        </div>
      </td>
      <td className="p-4 min-w-[400px] align-top">
        <div className="text-sm text-zinc-600 whitespace-pre-line">
          {question.penjelasan}
        </div>
      </td>
      <td className="p-4 min-w-[200px] align-top">
        <Textarea
          value={jawaban}
          onChange={(e) => setJawaban(e.target.value)}
          placeholder="Enter answer"
          onBlur={handleSave}
          rows={3}
        />
      </td>
      <td className="p-2 min-w-[400px] align-top">
        <div className="space-y-2">
          {documents.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setMoveDialogOpen(true)}
              className="w-full mb-2"
            >
              <Move className="w-3 h-3 mr-1" />
              Copy Files
            </Button>
          )}
          {documents.map((doc) => (
            <div
              key={doc.fileId}
              id={`file-${doc.fileId}`}
              className="flex items-center gap-2 bg-green-600 text-white px-2 py-1.5 rounded-lg hover:bg-green-700 transition-colors"
            >
              <a
                href={doc.webViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white hover:text-green-100 text-sm flex-1"
              >
                {doc.fileName}
              </a>
              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  onClick={() => window.open(doc.webViewLink, "_blank")}
                  className="p-1 bg-green-700 hover:bg-green-800 rounded transition-colors"
                  title="Open link"
                >
                  <LinkIcon className="w-4 h-4 text-white" />
                </button>
                <button
                  onClick={() => handleRemoveDocument(doc.fileId)}
                  className="p-1 bg-green-700 hover:bg-green-800 rounded transition-colors"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4 text-white" />
                </button>
              </div>
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setUploadDialogOpen(true)}
            className="w-full"
          >
            <Plus className="w-3 h-3 mr-1" />
            Tambah
          </Button>
        </div>
      </td>
      <td className="p-4 min-w-[500px] align-top">
        <div className="space-y-2">
          <Textarea
            value={keterangan}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder="Enter remarks"
            onBlur={handleSave}
            rows={3}
          />
          <Button size="sm" onClick={handleSave}>
            Simpan
          </Button>
        </div>
      </td>

      <DocumentUploadDialog
        open={uploadDialogOpen}
        onOpenChange={setUploadDialogOpen}
        onUploadSuccess={handleAddDocument}
        folderPath={folderPath}
        defaultFilename={kode}
        year={year}
        type={type}
        areaId={areaId}
        sectionId={sectionId}
        questionId={question._id}
      />

      <MoveFileDialog
        open={moveDialogOpen}
        onOpenChange={setMoveDialogOpen}
        files={documents}
        currentQuestion={
          areaId && sectionId
            ? {
                _id: question._id,
                kode: question.kode,
                fullKode: kode,
                pertanyaan: question.pertanyaan,
                sectionId,
                sectionName,
                sectionKode,
                areaId,
                areaName,
                areaKode,
                type,
              }
            : null
        }
        year={year}
        userId={user?._id as string}
        onMoveSuccess={() => {
          // Refresh submission to get updated files after copying
          // The submission query will automatically update
        }}
      />

      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!isDeleting) {
            setDeleteDialogOpen(open);
            if (!open) {
              setFileToDelete(null);
            }
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Document</AlertDialogTitle>
            <AlertDialogDescription>
              {fileToDelete && (
                <>
                  Are you sure you want to delete{" "}
                  <strong>
                    {
                      documents.find((doc) => doc.fileId === fileToDelete)
                        ?.fileName
                    }
                  </strong>
                  ? This action cannot be undone.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                if (!isDeleting) {
                  setDeleteDialogOpen(false);
                  setFileToDelete(null);
                }
              }}
              disabled={isDeleting}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700"
              disabled={isDeleting}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </tr>
  );
}
