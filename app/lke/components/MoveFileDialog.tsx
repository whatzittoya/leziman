"use client";

import { useState, useMemo, useEffect } from "react";
import { ArrowRight, ArrowLeft, Loader2 } from "lucide-react";
import { useMutation, useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Command,
  CommandInput,
  CommandList,
  CommandItem,
  CommandEmpty,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  generateFilenameWithKode,
  removeKodeFromFilename,
} from "@/lib/utils/kode";
import type { Id } from "@/lib/db-types";

interface FileEntry {
  fileId: string;
  fileName: string;
  webViewLink: string;
}

export interface QuestionLite {
  _id: string;
  kode: string;
  fullKode: string;
  pertanyaan: string;
  sectionId: string;
  sectionName: string;
  sectionKode: string;
  areaId: string;
  areaName: string;
  areaKode: number;
  formId: string | null;
  formSlug: string | null;
}

interface MoveFileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  files: FileEntry[];
  currentQuestion: QuestionLite | null;
  year: number;
  userId: string;
  targetColumnId?: string;
  onMoveSuccess: () => void;
  predestinedTarget?: QuestionLite | null;
}

interface FileToMove {
  sourceFile: FileEntry;
  newFileName: string;
}

export function MoveFileDialog({
  open,
  onOpenChange,
  files,
  currentQuestion,
  year,
  userId: _userId,
  targetColumnId,
  onMoveSuccess,
  predestinedTarget,
}: MoveFileDialogProps) {
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionLite | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [openCommand, setOpenCommand] = useState(false);
  const [filesToMove, setFilesToMove] = useState<FileToMove[]>([]);
  const [isMoving, setIsMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linkFiles = useMutation(api.lke.linkFilesToQuestion);
  const allQuestions = useQuery(
    api.questions.getAllQuestions,
    currentQuestion?.formId ? { formId: currentQuestion.formId as Id<"forms"> } : {},
  ) || [];

  useEffect(() => {
    if (open && predestinedTarget && !selectedQuestion) {
      setSelectedQuestion(predestinedTarget);
      if (files.length > 0 && filesToMove.length === 0) {
        const newFiles = files.map((file) => {
          const cleaned = removeKodeFromFilename(file.fileName);
          const slug = predestinedTarget.formSlug ?? "ITEM";
          const newFileName = generateFilenameWithKode(
            cleaned,
            slug,
            predestinedTarget.areaKode,
            predestinedTarget.sectionKode,
            predestinedTarget.kode,
          );
          return { sourceFile: file, newFileName };
        });
        setFilesToMove(newFiles);
      }
    }
  }, [open, predestinedTarget, selectedQuestion, files, filesToMove.length]);

  useEffect(() => {
    if (!open) {
      setFilesToMove([]);
      setSelectedQuestion(null);
      setSearchQuery("");
      setError(null);
    }
  }, [open]);

  const filtered = useMemo(() => {
    if (!searchQuery) return allQuestions;
    const lower = searchQuery.toLowerCase();
    return allQuestions.filter(
      (q) =>
        q.fullKode.toLowerCase().includes(lower) ||
        q.pertanyaan.toLowerCase().includes(lower) ||
        q.areaName.toLowerCase().includes(lower) ||
        q.sectionName.toLowerCase().includes(lower),
    );
  }, [searchQuery, allQuestions]);

  const target = predestinedTarget || selectedQuestion;

  const handleMoveFile = (file: FileEntry) => {
    if (!target) return;
    const slug = target.formSlug ?? "ITEM";
    const cleaned = removeKodeFromFilename(file.fileName);
    const newFileName = generateFilenameWithKode(
      cleaned,
      slug,
      target.areaKode,
      target.sectionKode,
      target.kode,
    );
    setFilesToMove([...filesToMove, { sourceFile: file, newFileName }]);
  };

  const handleMoveAll = () => {
    if (!target) return;
    const slug = target.formSlug ?? "ITEM";
    const newFiles = files
      .filter((file) => !filesToMove.some((ftm) => ftm.sourceFile.fileId === file.fileId))
      .map((file) => {
        const cleaned = removeKodeFromFilename(file.fileName);
        const newFileName = generateFilenameWithKode(
          cleaned,
          slug,
          target.areaKode,
          target.sectionKode,
          target.kode,
        );
        return { sourceFile: file, newFileName };
      });
    setFilesToMove([...filesToMove, ...newFiles]);
  };

  const handleMove = async () => {
    if (!target || filesToMove.length === 0) return;
    setIsMoving(true);
    setError(null);
    try {
      // Same stored file, linked to the target item under its new display name (no copy).
      await linkFiles({
        targetQuestionId: target._id,
        targetColumnId: target.formId === currentQuestion?.formId ? targetColumnId : undefined,
        year,
        files: filesToMove.map((ftm) => ({ fileId: ftm.sourceFile.fileId, fileName: ftm.newFileName })),
      });
      onMoveSuccess();
      onOpenChange(false);
      setFilesToMove([]);
      setSelectedQuestion(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to copy files");
    } finally {
      setIsMoving(false);
    }
  };

  const handleClose = () => {
    if (isMoving) return;
    onOpenChange(false);
    setFilesToMove([]);
    setSelectedQuestion(null);
    setSearchQuery("");
    setError(null);
  };

  const availableFiles = files.filter(
    (f) => !filesToMove.some((ftm) => ftm.sourceFile.fileId === f.fileId),
  );

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Copy Files</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {!predestinedTarget && (
            <div className="space-y-2">
              <label className="text-sm font-medium">Select target item</label>
              <Popover open={openCommand} onOpenChange={setOpenCommand}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={openCommand}
                    className="w-full justify-between"
                  >
                    {selectedQuestion
                      ? `${selectedQuestion.fullKode} — ${selectedQuestion.pertanyaan.substring(0, 50)}${selectedQuestion.pertanyaan.length > 50 ? "..." : ""}`
                      : "Search items..."}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput
                      placeholder="Search items..."
                      value={searchQuery}
                      onValueChange={setSearchQuery}
                    />
                    <CommandList>
                      <CommandEmpty>No items found.</CommandEmpty>
                      {filtered.slice(0, 50).map((question) => (
                        <CommandItem
                          key={question._id}
                          value={question._id}
                          onSelect={() => {
                            setSelectedQuestion({
                              _id: question._id,
                              kode: question.kode,
                              fullKode: question.fullKode,
                              pertanyaan: question.pertanyaan,
                              sectionId: question.sectionId,
                              sectionName: question.sectionName,
                              sectionKode: question.sectionKode,
                              areaId: question.areaId,
                              areaName: question.areaName,
                              areaKode: question.areaKode,
                              formId: question.formId,
                              formSlug: question.formSlug,
                            });
                            setOpenCommand(false);
                            setSearchQuery("");
                          }}
                        >
                          <div className="flex flex-col">
                            <span className="font-medium">
                              {question.fullKode} — {question.pertanyaan}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {question.areaName} / {question.sectionName}
                            </span>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          )}

          {target && (
            <div className="flex items-center gap-2 text-sm text-zinc-600">
              <span>{target.areaName}</span>
              <span>/</span>
              <span>{target.sectionName}</span>
              <span className="text-xs text-blue-600 ml-2">
                Target: {target.fullKode}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Available files</h3>
                {target && availableFiles.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={handleMoveAll} className="h-8 text-xs">
                    Copy all
                  </Button>
                )}
              </div>
              <div className="border rounded-lg p-2 space-y-2 max-h-[400px] overflow-y-auto">
                {availableFiles.length === 0 ? (
                  <p className="text-sm text-zinc-500 text-center py-4">No files available</p>
                ) : (
                  availableFiles.map((file) => (
                    <div
                      key={file.fileId}
                      className="flex items-center gap-2 p-2 bg-zinc-50 rounded hover:bg-zinc-100"
                    >
                      <span className="flex-1 text-sm truncate">{file.fileName}</span>
                      {target && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleMoveFile(file)}
                          className="h-7 w-7 p-0"
                        >
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-medium">Files to copy</h3>
              <div className="border rounded-lg p-2 space-y-2 max-h-[400px] overflow-y-auto">
                {filesToMove.length === 0 ? (
                  <p className="text-sm text-zinc-500 text-center py-4">No files selected</p>
                ) : (
                  filesToMove.map((ftm) => (
                    <div
                      key={ftm.sourceFile.fileId}
                      className="flex items-center gap-2 p-2 bg-green-50 rounded"
                    >
                      <Input
                        value={ftm.newFileName}
                        onChange={(e) =>
                          setFilesToMove(
                            filesToMove.map((other) =>
                              other.sourceFile.fileId === ftm.sourceFile.fileId
                                ? { ...other, newFileName: e.target.value }
                                : other,
                            ),
                          )
                        }
                        className="flex-1 h-8 text-sm"
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setFilesToMove(
                            filesToMove.filter(
                              (other) => other.sourceFile.fileId !== ftm.sourceFile.fileId,
                            ),
                          )
                        }
                        className="h-7 w-7 p-0"
                        disabled={isMoving}
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 text-sm rounded-md bg-red-50 text-red-600">{error}</div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={handleClose} disabled={isMoving}>
              Cancel
            </Button>
            <Button
              onClick={handleMove}
              disabled={!target || filesToMove.length === 0 || isMoving}
            >
              {isMoving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Copying...
                </>
              ) : (
                "Copy files"
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
