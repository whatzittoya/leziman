"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Plus,
  Trash2,
  Link as LinkIcon,
  Loader2,
  Move,
} from "lucide-react";
import { useMutation } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id } from "@/lib/db-types";
import { useAuth } from "@/app/contexts/AuthContext";
import { DocumentUploadDialog } from "./DocumentUploadDialog";
import { MoveFileDialog, QuestionLite } from "./MoveFileDialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { generateKode } from "@/lib/utils/kode";
import { isDemoMode, DEMO_FILE_PAGE } from "@/lib/demo";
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

export interface FormColumn {
  _id: string;
  formId: string;
  name: string;
  key: string;
  kind: "text" | "textarea" | "attachment" | "select";
  options?: string;
  required: boolean;
  order: number;
}

interface FileEntry {
  fileId: string;
  fileName: string;
  webViewLink: string;
}

interface QuestionRowProps {
  id?: string;
  question: Question;
  formId: string;
  formName: string;
  formSlug: string;
  areaKode: number;
  areaName: string;
  areaId: string;
  sectionKode: string;
  sectionName: string;
  sectionId: string;
  year: number;
  columns: FormColumn[];
  initialValuesByColumn: Record<string, string>;
  initialFilesByColumn: Record<string, FileEntry[]>;
}

export function QuestionRow({
  id,
  question,
  formId,
  formName,
  formSlug,
  areaKode,
  areaName,
  areaId,
  sectionKode,
  sectionName,
  sectionId,
  year,
  columns,
  initialValuesByColumn,
  initialFilesByColumn,
}: QuestionRowProps) {
  const { user } = useAuth();
  const upsertSubmission = useMutation(api.lke.upsertSubmission);
  const removeAttachment = useMutation(api.lke.removeAttachment);

  const [values, setValues] = useState<Record<string, string>>(initialValuesByColumn);
  const [filesByColumn, setFilesByColumn] = useState<Record<string, FileEntry[]>>(initialFilesByColumn);
  const [activeUploadColumn, setActiveUploadColumn] = useState<string | null>(null);
  const [moveDialog, setMoveDialog] = useState<{ columnId: string } | null>(null);
  const [fileToDelete, setFileToDelete] = useState<{ columnId: string; fileId: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Sync from server when initial data changes (year switch, save, upload elsewhere).
  // Values and files are synced separately so an upload doesn't wipe unsaved typing.
  const lastValuesRef = useRef<string>("");
  const lastFilesRef = useRef<string>("");
  useEffect(() => {
    const v = JSON.stringify(initialValuesByColumn);
    if (v !== lastValuesRef.current) {
      setValues(initialValuesByColumn);
      lastValuesRef.current = v;
    }
    const f = JSON.stringify(initialFilesByColumn);
    if (f !== lastFilesRef.current) {
      setFilesByColumn(initialFilesByColumn);
      lastFilesRef.current = f;
    }
  }, [initialValuesByColumn, initialFilesByColumn]);

  const kode = generateKode(formSlug, areaKode, sectionKode, question.kode);

  const handleSave = useCallback(async () => {
    if (!user) return;
    try {
      const valuePairs = columns
        .filter((c) => c.kind !== "attachment")
        .map((c) => ({ columnId: c._id as Id<"form_columns">, value: values[c._id] ?? "" }));
      const attachments = columns
        .filter((c) => c.kind === "attachment")
        .flatMap((c) =>
          (filesByColumn[c._id] ?? []).map((f) => ({
            columnId: c._id as Id<"form_columns">,
            fileId: f.fileId,
            fileName: f.fileName,
            webViewLink: f.webViewLink,
          })),
        );
      await upsertSubmission({
        userId: user._id as Id<"users">,
        questionId: question._id as Id<"questions">,
        year,
        values: valuePairs,
        attachments,
      });
    } catch (err) {
      console.error("Save failed:", err);
      alert(err instanceof Error ? err.message : "Failed to save");
    }
  }, [user, upsertSubmission, columns, values, filesByColumn, question._id, year]);

  const confirmDelete = async () => {
    if (!fileToDelete) return;
    try {
      setIsDeleting(true);
      await removeAttachment({
        questionId: question._id,
        year,
        columnId: fileToDelete.columnId,
        fileId: fileToDelete.fileId,
      });
      setFilesByColumn({
        ...filesByColumn,
        [fileToDelete.columnId]: (filesByColumn[fileToDelete.columnId] ?? []).filter(
          (f) => f.fileId !== fileToDelete.fileId,
        ),
      });
      setFileToDelete(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete file");
    } finally {
      setIsDeleting(false);
    }
  };

  const renderAttachmentCell = (column: FormColumn) => {
    const docs = filesByColumn[column._id] ?? [];
    const demo = isDemoMode();
    return (
      <div className="space-y-2">
        {docs.map((doc, index) => {
          const link = demo ? DEMO_FILE_PAGE : doc.webViewLink;
          const fileElId = demo ? `file-demo-${question._id}-${column._id}-${index}` : `file-${doc.fileId}`;
          return (
            <div
              key={fileElId}
              id={fileElId}
              className="flex items-center gap-2 bg-green-600 text-white px-2 py-1.5 rounded-lg hover:bg-green-700"
            >
              <a
                href={link}
                target={demo ? "_self" : "_blank"}
                rel="noopener noreferrer"
                className="text-white hover:text-green-100 text-sm flex-1"
              >
                {doc.fileName}
              </a>
              <button
                onClick={() => window.open(link, demo ? "_self" : "_blank")}
                className="p-1 bg-green-700 hover:bg-green-800 rounded"
                title="Open"
              >
                <LinkIcon className="w-4 h-4 text-white" />
              </button>
              <button
                onClick={() => setFileToDelete({ columnId: column._id, fileId: doc.fileId })}
                className="p-1 bg-green-700 hover:bg-green-800 rounded"
                title="Remove from this item"
              >
                <Trash2 className="w-4 h-4 text-white" />
              </button>
            </div>
          );
        })}
        {docs.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMoveDialog({ columnId: column._id })}
            className="w-full"
          >
            <Move className="w-3 h-3 mr-1" />
            Copy files
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setActiveUploadColumn(column._id)}
          className="w-full"
        >
          <Plus className="w-3 h-3 mr-1" />
          Add file
        </Button>
      </div>
    );
  };

  const renderTextCell = (column: FormColumn) => (
    <Input
      value={values[column._id] ?? ""}
      onChange={(e) => setValues({ ...values, [column._id]: e.target.value })}
      placeholder={column.name}
    />
  );

  const renderTextareaCell = (column: FormColumn) => (
    <Textarea
      value={values[column._id] ?? ""}
      onChange={(e) => setValues({ ...values, [column._id]: e.target.value })}
      placeholder={column.name}
      rows={3}
    />
  );

  const renderSelectCell = (column: FormColumn) => {
    const options = (column.options ?? "").split(";").map((s) => s.trim()).filter(Boolean);
    const current = values[column._id] ?? "";
    return (
      <Select
        value={current}
        onValueChange={(v) => setValues({ ...values, [column._id]: v })}
      >
        <SelectTrigger>
          <SelectValue placeholder={column.name} />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt} value={opt}>
              {opt}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  };

  const renderCell = (column: FormColumn) => {
    switch (column.kind) {
      case "text":
        return renderTextCell(column);
      case "textarea":
        return renderTextareaCell(column);
      case "select":
        return renderSelectCell(column);
      case "attachment":
        return renderAttachmentCell(column);
      default:
        return null;
    }
  };

  const currentQuestionLite: QuestionLite = {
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
    formId,
    formSlug,
  };

  return (
    <tr id={id} className="border-b border-zinc-200 hover:bg-zinc-50 bg-white">
      <td className="p-4 sticky left-0 bg-white z-10 min-w-[250px] border-r border-zinc-200 align-top">
        <div className="flex items-start gap-2">
          <p className="font-medium text-black flex-1">
            <span className="text-blue-600 font-semibold mr-2">{question.kode}</span>
            {question.pertanyaan}
          </p>
        </div>
      </td>
      <td className="p-4 min-w-[300px] align-top">
        <div className="text-sm text-zinc-600 whitespace-pre-line">{question.penjelasan}</div>
      </td>
      {columns.map((column) => (
        <td key={column._id} className="p-3 min-w-[250px] align-top">
          {renderCell(column)}
        </td>
      ))}
      <td className="p-3 align-top">
        <Button size="sm" onClick={handleSave}>
          Save
        </Button>
      </td>

      {activeUploadColumn && (
        <DocumentUploadDialog
          open={activeUploadColumn !== null}
          onOpenChange={(open) => !open && setActiveUploadColumn(null)}
          onUploadSuccess={(file) => {
            const colId = activeUploadColumn;
            setFilesByColumn({
              ...filesByColumn,
              [colId]: [...(filesByColumn[colId] ?? []), file],
            });
            setActiveUploadColumn(null);
          }}
          defaultFilename={kode}
          year={year}
          questionId={question._id}
          columnId={activeUploadColumn}
        />
      )}

      {moveDialog && (
        <MoveFileDialog
          open={moveDialog !== null}
          onOpenChange={(open) => !open && setMoveDialog(null)}
          files={filesByColumn[moveDialog.columnId] ?? []}
          currentQuestion={currentQuestionLite}
          year={year}
          userId={user?._id ?? ""}
          targetColumnId={moveDialog.columnId}
          onMoveSuccess={() => setMoveDialog(null)}
        />
      )}

      <AlertDialog
        open={fileToDelete !== null}
        onOpenChange={(open) => {
          if (!isDeleting && !open) setFileToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove document</AlertDialogTitle>
            <AlertDialogDescription>
              Remove this file from this item? The file stays in the library and in any other items that use it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700"
              disabled={isDeleting}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Removing...
                </>
              ) : (
                "Remove"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </tr>
  );
}
