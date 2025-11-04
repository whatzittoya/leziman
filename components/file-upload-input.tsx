"use client";

import type React from "react";

import { useState } from "react";
import { Upload, CheckCircle, AlertCircle } from "lucide-react";

import { Progress } from "@/components/ui/progress";
import {
  uploadFileToDrive,
  uploadFileFolderID,
} from "@/lib/google/google-drive";

export function FileUploadInput({
  id = "file-upload",
  folderId,
  subfolder,
  subfolderId,
  nameFile,
  onUploadSuccess,
}: {
  id?: string;
  folderId: string;
  subfolder?: string;
  subfolderId?: string;
  nameFile?: string;
  onUploadSuccess?: (fileId: string, parentFolderId: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState<React.ReactNode>("");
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

    if (fileSize > 2 * 1024 * 1024) {
      setStatus("error");
      setMessage("File size must be less than 2MB");
      return;
    }

    setFile(selectedFile);
    setStatus("idle");
    setMessage("");
    await handleSubmit(selectedFile);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await handleFileValidation(e.target.files[0]);
    }
  };

  const handleSubmit = async (file: File) => {
    if (!file) {
      setStatus("error");
      setMessage("Please select a file first");
      return;
    }

    try {
      setUploading(true);
      setProgress(0);
      setStatus("idle");

      // Simulate progress updates
      const progressInterval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 95) {
            clearInterval(progressInterval);
            return 95;
          }
          return prev + 5;
        });
      }, 200);

      let result;
      if (subfolderId) {
        result = await uploadFileFolderID(file, subfolderId, nameFile);
      } else {
        result = await uploadFileToDrive(file, folderId, subfolder, nameFile);
      }

      clearInterval(progressInterval);
      setProgress(100);
      setStatus("success");
      setMessage(
        <span>
          Dokumen berhasil diunggah! (
          <a
            href={`https://drive.google.com/file/d/${result?.fileId}/view?usp=sharing`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:underline"
          >
            Buka Dokumen {nameFile}
          </a>
          )
        </span>
      );

      // Call the onUploadSuccess callback with the file ID
      if (onUploadSuccess) {
        onUploadSuccess(result?.fileId, result?.parentFolderId);
      }
    } catch (error) {
      setStatus("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "An error occurred during upload"
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid w-full items-center gap-4">
        <div className="flex flex-col space-y-2">
          <div
            className={`flex items-center justify-center w-full cursor-pointer bg-gray-50 hover:bg-gray-100 border-gray-300 ${
              isDragging ? "border-green-500 bg-green-50" : ""
            }`}
          >
            <label
              htmlFor={id}
              className={`flex items-center justify-center w-full border-2 border-dashed rounded-lg `}
              onDragEnter={handleDragEnter}
              onDragLeave={handleDragLeave}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
            >
              <label
                htmlFor={id}
                className="flex flex-col items-center justify-center w-full h-48"
              >
                <div className="flex flex-col items-center justify-center pt-8 pb-8">
                  <Upload
                    className={`w-10 h-10 mb-4 ${
                      isDragging ? "text-green-500" : "text-gray-500"
                    }`}
                  />
                  <p
                    className={`mb-2 text-base ${
                      isDragging
                        ? "text-green-500"
                        : "text-gray-500 dark:text-gray-400"
                    }`}
                  >
                    <span className="font-semibold">Click to upload</span> or
                    drag and drop
                  </p>
                  <p
                    className={`text-sm ${
                      isDragging ? "text-green-500" : "text-gray-500"
                    }`}
                  >
                    {file ? file.name : "DOC or PDF files up to 2MB"}
                  </p>
                </div>
              </label>
              <input
                id={id}
                type="file"
                accept=".pdf,.doc,.docx"
                className="hidden"
                onChange={handleFileChange}
                disabled={uploading}
              />
            </label>
          </div>
        </div>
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
    </div>
  );
}
