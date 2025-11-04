"use client";

import { useState, useMemo, useEffect } from "react";
import { ArrowRight, ArrowLeft, Loader2 } from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { generateFilenameWithKode, removeKodeFromFilename } from "@/lib/utils/kode";
import { copyFileToQuestion } from "@/lib/service/copy-file";

interface File {
  fileId: string;
  fileName: string;
  webViewLink: string;
}

interface Question {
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
  type: "pemenuhan" | "reform";
}

interface MoveFileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  files: File[];
  currentQuestion: Question | null;
  year: number;
  userId: string;
  onMoveSuccess: () => void;
  predestinedTarget?: Question | null;
}

interface FileToMove {
  sourceFile: File;
  newFileName: string;
}

export function MoveFileDialog({
  open,
  onOpenChange,
  files,
  year,
  userId,
  onMoveSuccess,
  predestinedTarget,
}: MoveFileDialogProps) {
  const [selectedQuestion, setSelectedQuestion] = useState<Question | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [openCommand, setOpenCommand] = useState(false);
  const [filesToMove, setFilesToMove] = useState<FileToMove[]>([]);
  const [isMoving, setIsMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-select predestined target when dialog opens
  useEffect(() => {
    if (open && predestinedTarget && !selectedQuestion) {
      setSelectedQuestion(predestinedTarget);
      // Auto-add all files when predestined target is set
      if (files.length > 0 && filesToMove.length === 0) {
        const newFiles = files.map((file) => {
          const cleanedFilename = removeKodeFromFilename(file.fileName);
          const newFileName = generateFilenameWithKode(
            cleanedFilename,
            predestinedTarget.type,
            predestinedTarget.areaKode,
            predestinedTarget.sectionKode,
            predestinedTarget.kode
          );
          return { sourceFile: file, newFileName };
        });
        setFilesToMove(newFiles);
      }
    }
  }, [open, predestinedTarget, selectedQuestion, files, filesToMove.length]);

  const allQuestions = useQuery(api.questions.getAllQuestions) || [];

  const filteredQuestions = useMemo(() => {
    const questions = allQuestions || [];
    if (!searchQuery) return questions;
    const query = searchQuery.toLowerCase();
    return questions.filter(
      (q: Question) =>
        q.fullKode.toLowerCase().includes(query) ||
        q.pertanyaan.toLowerCase().includes(query) ||
        q.areaName.toLowerCase().includes(query) ||
        q.sectionName.toLowerCase().includes(query)
    );
  }, [searchQuery, allQuestions]);

  const handleSelectQuestion = (question: Question) => {
    setSelectedQuestion(question);
    setOpenCommand(false);
    setSearchQuery("");
  };

  const handleMoveFile = (file: File) => {
    const targetQuestion = predestinedTarget || selectedQuestion;
    if (!targetQuestion) return;

    const cleanedFilename = removeKodeFromFilename(file.fileName);
    const newFileName = generateFilenameWithKode(
      cleanedFilename,
      targetQuestion.type,
      targetQuestion.areaKode,
      targetQuestion.sectionKode,
      targetQuestion.kode
    );

    setFilesToMove([...filesToMove, { sourceFile: file, newFileName }]);
  };

  const handleMoveAll = () => {
    const targetQuestion = predestinedTarget || selectedQuestion;
    if (!targetQuestion) return;

    const newFiles = files
      .filter((file) => !filesToMove.some((ftm) => ftm.sourceFile.fileId === file.fileId))
      .map((file) => {
        const cleanedFilename = removeKodeFromFilename(file.fileName);
        const newFileName = generateFilenameWithKode(
          cleanedFilename,
          targetQuestion.type,
          targetQuestion.areaKode,
          targetQuestion.sectionKode,
          targetQuestion.kode
        );
        return { sourceFile: file, newFileName };
      });

    setFilesToMove([...filesToMove, ...newFiles]);
  };

  const handleRemoveFile = (fileId: string) => {
    setFilesToMove(filesToMove.filter((ftm) => ftm.sourceFile.fileId !== fileId));
  };

  const handleUpdateFileName = (fileId: string, newFileName: string) => {
    setFilesToMove(
      filesToMove.map((ftm) =>
        ftm.sourceFile.fileId === fileId
          ? { ...ftm, newFileName }
          : ftm
      )
    );
  };

  const handleMove = async () => {
    const targetQuestion = predestinedTarget || selectedQuestion;
    if (!targetQuestion || filesToMove.length === 0) return;

    setIsMoving(true);
    setError(null);

    try {
      for (const fileToMove of filesToMove) {
        await copyFileToQuestion({
          sourceFileId: fileToMove.sourceFile.fileId,
          sourceFileName: fileToMove.sourceFile.fileName,
          targetQuestionId: targetQuestion._id,
          newFileName: fileToMove.newFileName,
          year,
          userId,
        });
      }

      onMoveSuccess();
      onOpenChange(false);
      setFilesToMove([]);
      setSelectedQuestion(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to copy files");
    } finally {
      setIsMoving(false);
    }
  };

  const handleClose = () => {
    if (!isMoving) {
      onOpenChange(false);
      setFilesToMove([]);
      setSelectedQuestion(null);
      setSearchQuery("");
      setError(null);
    }
  };

  // Reset state when dialog closes
  useEffect(() => {
    if (!open) {
      setFilesToMove([]);
      setSelectedQuestion(null);
      setSearchQuery("");
      setError(null);
    }
  }, [open]);

  const availableFiles = files.filter(
    (file) => !filesToMove.some((ftm) => ftm.sourceFile.fileId === file.fileId)
  );

  const breadcrumbItems = selectedQuestion
    ? [
        {
          label: selectedQuestion.type === "pemenuhan" ? "PEMENUHAN" : "REFORM",
        },
        { label: selectedQuestion.areaName },
        { label: selectedQuestion.sectionName },
      ]
    : [];

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Copy Files</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Question Selection - Hide if predestined target is provided */}
          {!predestinedTarget && (
            <div className="space-y-2">
              <label className="text-sm font-medium">Select Target Question</label>
              <Popover open={openCommand} onOpenChange={setOpenCommand}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={openCommand}
                    className="w-full justify-between"
                  >
                    {selectedQuestion
                      ? `${selectedQuestion.fullKode} - ${selectedQuestion.pertanyaan.substring(0, 50)}${selectedQuestion.pertanyaan.length > 50 ? "..." : ""}`
                      : "Search questions..."}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput
                      placeholder="Search questions..."
                      value={searchQuery}
                      onValueChange={setSearchQuery}
                    />
                    <CommandList>
                      <CommandEmpty>No questions found.</CommandEmpty>
                      {filteredQuestions.slice(0, 50).map((question: Question) => (
                        <CommandItem
                          key={question._id}
                          value={question._id}
                          onSelect={() => handleSelectQuestion(question)}
                        >
                          <div className="flex flex-col">
                            <span className="font-medium">
                              {question.fullKode} - {question.pertanyaan}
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

          {/* Breadcrumb */}
          {(selectedQuestion || predestinedTarget) && (
            <div className="flex items-center gap-2 text-sm text-zinc-600">
              {(predestinedTarget ? [
                {
                  label: predestinedTarget.type === "pemenuhan" ? "PEMENUHAN" : "REFORM",
                },
                { label: predestinedTarget.areaName },
                { label: predestinedTarget.sectionName },
              ] : breadcrumbItems).map((item, index) => (
                <div key={index} className="flex items-center gap-2">
                  {index > 0 && <span>/</span>}
                  <span>{item.label}</span>
                </div>
              ))}
              {predestinedTarget && (
                <span className="text-xs text-blue-600 ml-2">
                  (Target: {predestinedTarget.fullKode})
                </span>
              )}
            </div>
          )}

          {/* Two Column Layout */}
          <div className="grid grid-cols-2 gap-4">
            {/* Left Column - Available Files */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Available Files</h3>
                {(selectedQuestion || predestinedTarget) && availableFiles.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleMoveAll}
                    className="h-8 text-xs"
                  >
                    Copy All
                  </Button>
                )}
              </div>
              <div className="border rounded-lg p-2 space-y-2 max-h-[400px] overflow-y-auto">
                {availableFiles.length === 0 ? (
                  <p className="text-sm text-zinc-500 text-center py-4">
                    No files available
                  </p>
                ) : (
                  availableFiles.map((file) => (
                    <div
                      key={file.fileId}
                      className="flex items-center gap-2 p-2 bg-zinc-50 rounded hover:bg-zinc-100"
                    >
                      <span className="flex-1 text-sm truncate">{file.fileName}</span>
                      {(selectedQuestion || predestinedTarget) && (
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

            {/* Right Column - Files to Move */}
            <div className="space-y-2">
              <h3 className="text-sm font-medium">Files to Copy</h3>
              <div className="border rounded-lg p-2 space-y-2 max-h-[400px] overflow-y-auto">
                {filesToMove.length === 0 ? (
                  <p className="text-sm text-zinc-500 text-center py-4">
                    No files selected for copying
                  </p>
                ) : (
                  filesToMove.map((fileToMove) => (
                    <div
                      key={fileToMove.sourceFile.fileId}
                      className="flex items-center gap-2 p-2 bg-green-50 rounded"
                    >
                      <Input
                        value={fileToMove.newFileName}
                        onChange={(e) =>
                          handleUpdateFileName(
                            fileToMove.sourceFile.fileId,
                            e.target.value
                          )
                        }
                        className="flex-1 h-8 text-sm"
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveFile(fileToMove.sourceFile.fileId)}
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
            <div className="p-3 text-sm rounded-md bg-red-50 text-red-600">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={handleClose}
              disabled={isMoving}
            >
              Cancel
            </Button>
            <Button
            onClick={handleMove}
            disabled={(!selectedQuestion && !predestinedTarget) || filesToMove.length === 0 || isMoving}
          >
            {isMoving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Copying...
              </>
            ) : (
              "Copy Files"
            )}
          </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

