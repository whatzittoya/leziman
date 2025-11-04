"use client";

import { useState } from "react";
import { Upload, CheckCircle, AlertCircle } from "lucide-react";
import { uploadFileWithFolders } from "@/lib/service/upload";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

interface DocumentUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploadSuccess: (file: {
    fileId: string;
    fileName: string;
    parentFolderId?: string;
    webViewLink: string;
  }) => void;
  folderPath: string;
  defaultFilename: string;
  year: number;
  type: "pemenuhan" | "reform";
  areaId?: string;
  sectionId?: string;
  questionId?: string;
}

export function DocumentUploadDialog({
  open,
  onOpenChange,
  onUploadSuccess,
  folderPath,
  defaultFilename,
  year,
  type,
  areaId,
  sectionId,
  questionId,
}: DocumentUploadDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [filename, setFilename] = useState(defaultFilename);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      await handleFileValidation(droppedFile);
    }
  };

  const handleFileValidation = async (selectedFile: File) => {
    const fileType = selectedFile.type;
    const fileSize = selectedFile.size;

    if (
      ![
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ].includes(fileType)
    ) {
      setStatus("error");
      setMessage("Only DOC and PDF files are allowed");
      return;
    }

    if (fileSize > 10 * 1024 * 1024) {
      setStatus("error");
      setMessage("File size must be less than 10MB");
      return;
    }

    setFile(selectedFile);
    setStatus("idle");
    setMessage("");
    setFilename(`${defaultFilename} ${selectedFile.name}`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await handleFileValidation(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file || !filename) {
      setStatus("error");
      setMessage("Please select a file and provide a filename");
      return;
    }

    try {
      setUploading(true);
      setProgress(0);
      setStatus("loading");

      // Simulate progress
      const progressInterval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + 5;
        });
      }, 200);

      // Upload file and save folders to DB using service
      const result = await uploadFileWithFolders({
        file,
        folderPath,
        filename,
        year,
        type,
        areaId,
        sectionId,
        questionId,
      });

      clearInterval(progressInterval);
      setProgress(100);
      setStatus("success");
      setMessage("File uploaded successfully!");

      setTimeout(() => {
        onUploadSuccess({
          fileId: result.fileId,
          fileName: result.fileName,
          parentFolderId: result.parentFolderId,
          webViewLink: result.webViewLink,
        });
        setFile(null);
        setFilename(defaultFilename);
        setStatus("idle");
        setMessage("");
        setProgress(0);
        onOpenChange(false);
      }, 1000);
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleClose = () => {
    if (!uploading) {
      onOpenChange(false);
      setFile(null);
      setFilename(defaultFilename);
      setStatus("idle");
      setMessage("");
      setProgress(0);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload Document</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">File Name</label>
            <Input
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="Enter filename"
              disabled={uploading}
            />
          </div>

          <div
            className={`flex items-center justify-center w-full border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
              isDragging
                ? "border-green-500 bg-green-50"
                : "border-gray-300 bg-gray-50"
            }`}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <label className="flex flex-col items-center justify-center w-full h-48">
              <div className="flex flex-col items-center justify-center pt-8 pb-8">
                <Upload
                  className={`w-10 h-10 mb-4 ${
                    isDragging ? "text-green-500" : "text-gray-500"
                  }`}
                />
                <p
                  className={`mb-2 text-base ${
                    isDragging ? "text-green-500" : "text-gray-500"
                  }`}
                >
                  <span className="font-semibold">Click to upload</span> or drag
                  and drop
                </p>
                <p
                  className={`text-sm ${
                    isDragging ? "text-green-500" : "text-gray-500"
                  }`}
                >
                  {file ? file.name : "DOC or PDF files up to 10MB"}
                </p>
              </div>
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                className="hidden"
                onChange={handleFileChange}
                disabled={uploading}
              />
            </label>
          </div>

          {uploading && (
            <div className="space-y-2">
              <Progress value={progress} className="h-2" />
              <p className="text-sm text-center text-muted-foreground">
                Uploading... {progress}%
              </p>
            </div>
          )}

          {status === "success" && (
            <div className="flex items-center p-3 text-sm rounded-md bg-green-50 text-green-600">
              <CheckCircle className="w-4 h-4 mr-2" />
              <span>{message}</span>
            </div>
          )}

          {status === "error" && (
            <div className="flex items-center p-3 text-sm rounded-md bg-red-50 text-red-600">
              <AlertCircle className="w-4 h-4 mr-2" />
              <span>{message}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={handleClose}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button onClick={handleUpload} disabled={uploading || !file}>
              Upload
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
