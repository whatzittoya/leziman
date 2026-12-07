"use client";

import { useState } from "react";
import { Upload, CheckCircle, AlertCircle } from "lucide-react";
import { uploadToLibrary } from "@/lib/actions/library";
import { invalidateAll } from "@/lib/data/hooks";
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
  onUploadSuccess: (file: { fileId: string; fileName: string; webViewLink: string }) => void;
  defaultFilename: string;
  year: number;
  questionId: string;
  columnId?: string;
}

export function DocumentUploadDialog({
  open,
  onOpenChange,
  onUploadSuccess,
  defaultFilename,
  year,
  questionId,
  columnId,
}: DocumentUploadDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [filename, setFilename] = useState(defaultFilename);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);

  const handleFileValidation = async (selectedFile: File) => {
    const allowed = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "image/jpeg",
      "image/png",
    ];
    if (!allowed.includes(selectedFile.type)) {
      setStatus("error");
      setMessage("Only PDF, Word, Excel, JPG and PNG files are allowed");
      return;
    }
    if (selectedFile.size > 50 * 1024 * 1024) {
      setStatus("error");
      setMessage("File size must be less than 50 MB");
      return;
    }
    setFile(selectedFile);
    setStatus("idle");
    setMessage("");
    setFilename(`${defaultFilename} ${selectedFile.name}`);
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
      const progressInterval = setInterval(() => {
        setProgress((p) => (p >= 90 ? 90 : p + 5));
      }, 200);
      const body = new FormData();
      body.set("file", file);
      body.set("filename", filename);
      body.set("questionId", questionId);
      body.set("year", String(year));
      if (columnId) body.set("columnId", columnId);
      const result = await uploadToLibrary(body);
      invalidateAll();
      clearInterval(progressInterval);
      setProgress(100);
      setStatus("success");
      setMessage("File uploaded successfully");
      setTimeout(() => {
        onUploadSuccess({
          fileId: result.fileId,
          fileName: result.fileName,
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
    if (uploading) return;
    onOpenChange(false);
    setFile(null);
    setFilename(defaultFilename);
    setStatus("idle");
    setMessage("");
    setProgress(0);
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
              isDragging ? "border-primary bg-primary-soft" : "border-input bg-secondary"
            }`}
            onDragEnter={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                await handleFileValidation(e.dataTransfer.files[0]);
              }
            }}
          >
            <label className="flex flex-col items-center justify-center w-full h-48">
              <div className="flex flex-col items-center justify-center pt-8 pb-8">
                <Upload className="w-10 h-10 mb-4 text-gray-500" />
                <p className="mb-2 text-base text-gray-500">
                  <span className="font-semibold">Click to upload</span> or drag and drop
                </p>
                <p className="text-sm text-gray-500">
                  {file ? file.name : "PDF, Word, Excel or image, up to 50 MB"}
                </p>
              </div>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                className="hidden"
                onChange={async (e) => {
                  if (e.target.files && e.target.files[0]) {
                    await handleFileValidation(e.target.files[0]);
                  }
                }}
                disabled={uploading}
              />
            </label>
          </div>

          {uploading && (
            <div className="space-y-2">
              <Progress value={progress} className="h-2" />
              <p className="text-sm text-center text-muted-foreground">Uploading... {progress}%</p>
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
            <Button variant="outline" onClick={handleClose} disabled={uploading}>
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
