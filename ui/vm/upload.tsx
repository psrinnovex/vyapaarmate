"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uploadMedia, UploadError, type Purpose } from "@/features/media/upload";

export interface PhotoUploadState {
  status: "idle" | "uploading" | "done" | "failed";
  /** 0 to 1. */
  progress: number;
  stage: "preparing" | "uploading" | "processing" | null;
  error: string | null;
  /** An on-device preview while it uploads. */
  preview: string | null;
}

const IDLE: PhotoUploadState = { status: "idle", progress: 0, stage: null, error: null, preview: null };

/**
 * Picks up a chosen file and uploads it: shows a preview at once, reports progress, and keeps the
 * file so "Try again" works after a dropped connection. Resolves to the stored reference.
 */
export function usePhotoUpload(purpose: Purpose, shopId: string | null) {
  const [state, setState] = useState<PhotoUploadState>(IDLE);
  const last = useRef<File | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      abort.current?.abort();
      if (state.preview) URL.revokeObjectURL(state.preview);
    },
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const upload = useCallback(
    async (file: File): Promise<string | null> => {
      last.current = file;
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      const preview = URL.createObjectURL(file);
      setState((old) => {
        if (old.preview) URL.revokeObjectURL(old.preview);
        return { status: "uploading", progress: 0, stage: "preparing", error: null, preview };
      });
      try {
        const { ref } = await uploadMedia(file, {
          purpose,
          shopId,
          signal: controller.signal,
          onProgress: (p) => setState((old) => ({ ...old, progress: p.value, stage: p.stage }))
        });
        setState((old) => ({ ...old, status: "done", progress: 1, stage: null }));
        return ref;
      } catch (error) {
        if (controller.signal.aborted) return null;
        setState((old) => ({ ...old, status: "failed", stage: null, error: error instanceof UploadError ? error.message : "The upload failed. Try again." }));
        return null;
      }
    },
    [purpose, shopId]
  );
  const retry = useCallback(() => (last.current ? upload(last.current) : Promise.resolve(null)), [upload]);
  const reset = useCallback(() => {
    abort.current?.abort();
    setState((old) => {
      if (old.preview) URL.revokeObjectURL(old.preview);
      return IDLE;
    });
  }, []);
  return { state, upload, retry, reset };
}

/** Sits over a photo tile while it uploads: progress, or what went wrong with a retry. */
export function UploadVeil({ state, onRetry }: { state: PhotoUploadState; onRetry: () => void }) {
  if (state.status !== "uploading" && state.status !== "failed") return null;
  const failed = state.status === "failed";
  return (
    <span
      role={failed ? "alert" : "status"}
      aria-live="polite"
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        padding: 8,
        textAlign: "center",
        fontSize: 12,
        fontWeight: 700,
        color: "#fff",
        background: failed ? "rgba(140, 20, 20, 0.78)" : "rgba(0, 0, 0, 0.45)"
      }}
    >
      {failed ? (
        <>
          <span>{state.error}</span>
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onRetry();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                onRetry();
              }
            }}
            style={{ textDecoration: "underline", cursor: "pointer" }}
          >
            Try again
          </span>
        </>
      ) : (
        <>
          <span style={{ width: "70%", maxWidth: 120, height: 4, borderRadius: 2, background: "rgba(255,255,255,.35)", overflow: "hidden" }}>
            <span style={{ display: "block", height: "100%", width: `${Math.round(state.progress * 100)}%`, background: "#1ec926", transition: "width 160ms linear" }} />
          </span>
          <span>{state.stage === "processing" ? "Finishing…" : `${Math.round(state.progress * 100)}%`}</span>
        </>
      )}
    </span>
  );
}
