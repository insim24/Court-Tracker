"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  createCaseFileUpload,
  deleteCaseFile,
  finalizeCaseFileUpload,
  getCaseFileViewUrl,
  renameCaseFile,
} from "@/app/case-files-actions";
import { MAX_CASE_FILE_BYTES, type CaseFileRow } from "@/lib/case-files";
import { EmptyState } from "@/components/ui";
import { reportClient } from "@/components/client-diagnostics";
import { formatIstDate } from "@/lib/date";

const BUCKET = "case-files";

function formatSize(bytes: number | null) {
  if (bytes === null) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function todayLabel() {
  return formatIstDate(new Date()).replaceAll("/", "-");
}

// Turns camera photos into one multi-page PDF, entirely in the browser.
// Photos are downscaled first so a 10-page scan stays a few MB.
async function photosToPdf(photos: File[]): Promise<Blob> {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const PAGE_WIDTH = 595; // A4 width in points
  for (const photo of photos) {
    const bitmap = await createImageBitmap(photo);
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const jpeg = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Couldn't read photo."))),
        "image/jpeg",
        0.75,
      ),
    );
    const image = await pdf.embedJpg(await jpeg.arrayBuffer());
    const height = (PAGE_WIDTH * image.height) / image.width;
    pdf
      .addPage([PAGE_WIDTH, height])
      .drawImage(image, { x: 0, y: 0, width: PAGE_WIDTH, height });
  }
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

async function uploadOne(
  caseId: string,
  body: Blob,
  fileName: string,
): Promise<string | null> {
  if (body.size > MAX_CASE_FILE_BYTES) {
    return `${fileName}: larger than 25 MB.`;
  }
  const start = await createCaseFileUpload(caseId, body.size);
  if (start.error !== null) return `${fileName}: ${start.error}`;

  const { error: uploadError } = await createClient()
    .storage.from(BUCKET)
    .uploadToSignedUrl(start.path, start.token, body, {
      contentType: "application/pdf",
    });
  if (uploadError) return `${fileName}: ${uploadError.message}`;

  const done = await finalizeCaseFileUpload(caseId, start.path, fileName);
  return done.error ? `${fileName}: ${done.error}` : null;
}

function FileItem({
  file,
  onView,
}: {
  file: CaseFileRow;
  onView: (file: CaseFileRow) => void;
}) {
  const [mode, setMode] = useState<"idle" | "rename" | "confirm-delete">("idle");
  const [name, setName] = useState(file.file_name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function saveRename(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await renameCaseFile(file.id, name);
      if (res.error) setError(res.error);
      else {
        setError(null);
        setMode("idle");
      }
    });
  }

  function confirmDelete() {
    startTransition(async () => {
      const res = await deleteCaseFile(file.id);
      if (res.error) setError(res.error);
    });
  }

  return (
    <li className="flex flex-col gap-2 py-3">
      {mode === "rename" ? (
        <form onSubmit={saveRename} className="flex flex-col gap-2 sm:flex-row">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="File name"
            autoFocus
            className="input min-w-0 flex-1"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="btn btn-primary"
            >
              {pending ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setName(file.file_name);
                setMode("idle");
              }}
              className="btn btn-ghost"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex items-start gap-3">
          <span aria-hidden className="mt-0.5 rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700 ring-1 ring-red-200 ring-inset dark:bg-red-950/50 dark:text-red-300 dark:ring-red-800/60">
            PDF
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="break-words text-sm text-foreground">{file.file_name}</span>
            <span className="text-[11px] text-muted">
              {formatSize(file.size_bytes)} · added{" "}
              {formatIstDate(file.uploaded_at)}
            </span>
          </div>
        </div>
      )}

      {mode === "idle" && (
        <div className="flex gap-1 pl-10">
          <button
            type="button"
            onClick={() => onView(file)}
            className="btn btn-sm btn-soft"
          >
            View
          </button>
          <button
            type="button"
            onClick={() => setMode("rename")}
            className="btn btn-sm btn-ghost"
          >
            Rename
          </button>
          <button
            type="button"
            onClick={() => setMode("confirm-delete")}
            className="btn btn-sm btn-danger"
          >
            Delete
          </button>
        </div>
      )}

      {mode === "confirm-delete" && (
        <div className="ml-10 flex flex-wrap items-center gap-2 rounded-lg bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
          Delete this file permanently?
          <button
            type="button"
            onClick={confirmDelete}
            disabled={pending}
            className="btn btn-sm btn-danger-solid"
          >
            {pending ? "Deleting…" : "Delete"}
          </button>
          <button
            type="button"
            onClick={() => setMode("idle")}
            className="btn btn-sm btn-ghost"
          >
            Keep
          </button>
        </div>
      )}

      {error && (
        <span className="text-error pl-10 text-xs" role="alert">
          {error}
        </span>
      )}
    </li>
  );
}

function CaseFilesDialog({
  caseId,
  caseTitle,
  files,
  onClose,
}: {
  caseId: string;
  caseTitle: string;
  files: CaseFileRow[];
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [scanPages, setScanPages] = useState<File[]>([]);
  const [scanName, setScanName] = useState(() => `Scan ${todayLabel()}`);
  const [viewing, setViewing] = useState<{ name: string; url: string } | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    reportClient("dialog-effect", d ? `found, open=${d.open}` : "no dialog element");
    try {
      if (d && !d.open) d.showModal();
      const r = d?.getBoundingClientRect();
      reportClient("dialog-shown", `open=${d?.open} rect=${r ? [r.x, r.y, r.width, r.height].map(Math.round).join(",") : "-"}`);
    } catch (err) {
      reportClient("dialog-error", String(err));
    }
  }, []);

  async function uploadPdfs(list: FileList | null) {
    if (!list || list.length === 0) return;
    const pdfs = [...list];
    const problems: string[] = [];
    for (let i = 0; i < pdfs.length; i++) {
      const f = pdfs[i];
      setBusy(`Uploading ${i + 1} of ${pdfs.length}…`);
      if (f.type && f.type !== "application/pdf") {
        problems.push(`${f.name}: not a PDF.`);
        continue;
      }
      const err = await uploadOne(caseId, f, f.name);
      if (err) problems.push(err);
    }
    setErrors(problems);
    setBusy(null);
    if (pdfInputRef.current) pdfInputRef.current.value = "";
  }

  async function saveScan() {
    if (scanPages.length === 0) return;
    setBusy(`Making a ${scanPages.length}-page PDF…`);
    try {
      const pdf = await photosToPdf(scanPages);
      setBusy("Uploading scan…");
      const err = await uploadOne(caseId, pdf, scanName);
      if (err) setErrors([err]);
      else {
        setErrors([]);
        setScanPages([]);
        setScanName(`Scan ${todayLabel()}`);
      }
    } catch (e) {
      setErrors([e instanceof Error ? e.message : "Couldn't make the PDF."]);
    }
    setBusy(null);
  }

  async function view(file: CaseFileRow) {
    setFallbackUrl(null);
    // Phones can't show a PDF inside the page, so open a new tab. It has to
    // be opened right now, during the tap, or the popup blocker stops it;
    // the signed URL is filled in once the server returns it.
    const inline = window.matchMedia("(min-width: 1024px)").matches;
    const tab = inline ? null : window.open("about:blank", "_blank");
    const res = await getCaseFileViewUrl(file.id);
    if (!res.url) {
      tab?.close();
      setErrors([res.error ?? "Couldn't open the file."]);
      return;
    }
    if (inline) {
      setViewing({ name: file.file_name, url: res.url });
    } else if (tab) {
      tab.opener = null;
      tab.location.replace(res.url);
    } else {
      setFallbackUrl(res.url);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={() => {
        reportClient("dialog-closed");
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) dialogRef.current?.close();
      }}
      className={[
        "m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-3xl border border-border bg-surface p-0 text-foreground shadow-raised backdrop:bg-black/50 backdrop:backdrop-blur-sm",
        "sm:m-auto sm:rounded-2xl",
        viewing ? "sm:h-[90dvh] sm:max-w-5xl" : "sm:max-w-lg",
      ].join(" ")}
    >
      {/* No h-full here: the dialog's height is "fit-content", so a 100%
          child is circular, and real iPhone browsers resolve it to 0,
          collapsing the sheet to a 2px line. Content sets the height; only
          the desktop PDF viewer (where the dialog has a fixed height)
          fills it. */}
      <div
        className={[
          "flex max-h-[92dvh] flex-col",
          viewing ? "sm:h-full" : "",
        ].join(" ")}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border p-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold">
              {viewing ? viewing.name : "Case files"}
            </h2>
            <p className="truncate text-xs text-muted">{caseTitle}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            {viewing && (
              <>
                <a
                  href={viewing.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm btn-ghost"
                >
                  New tab
                </a>
                <button
                  type="button"
                  onClick={() => setViewing(null)}
                  className="btn btn-sm btn-ghost"
                >
                  ← Files
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close"
              className="btn btn-sm btn-ghost text-lg leading-none text-muted"
            >
              ×
            </button>
          </div>
        </div>

        {viewing ? (
          <iframe
            src={viewing.url}
            title={viewing.name}
            className="min-h-[70dvh] w-full flex-1 bg-white"
          />
        ) : (
          <div className="flex flex-col gap-4 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {/* Each button is a <label> wrapping its file input, and the
                input is only visually hidden (sr-only), never display:none.
                iPhone Safari ignores code that "clicks" a fully hidden file
                input, so the picker never opened there; a real tap on a
                label always opens it, on every browser. */}
            <div className="grid grid-cols-2 gap-2">
              <label
                className={[
                  "btn btn-primary min-h-12 cursor-pointer rounded-2xl has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                  busy !== null ? "pointer-events-none opacity-50" : "",
                ].join(" ")}
              >
                Upload PDFs
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  disabled={busy !== null}
                  className="sr-only"
                  onChange={(e) => uploadPdfs(e.target.files)}
                />
              </label>
              <label
                className={[
                  "btn btn-soft min-h-12 cursor-pointer rounded-2xl has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                  busy !== null ? "pointer-events-none opacity-50" : "",
                ].join(" ")}
              >
                {scanPages.length > 0 ? "Scan next page" : "Scan with camera"}
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={busy !== null}
                  className="sr-only"
                  onChange={(e) => {
                    const picked = e.target.files ? [...e.target.files] : [];
                    setScanPages((prev) => [...prev, ...picked]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            {scanPages.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl border border-dashed border-accent-border p-3">
                <p className="text-xs text-muted">
                  {scanPages.length} page{scanPages.length === 1 ? "" : "s"} scanned.
                  Tap &quot;Scan next page&quot; for more, then save them as one PDF.
                </p>
                <input
                  value={scanName}
                  onChange={(e) => setScanName(e.target.value)}
                  aria-label="Name for the scanned PDF"
                  className="input"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={saveScan}
                    disabled={busy !== null}
                    className="btn btn-primary flex-1"
                  >
                    Save as PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setScanPages([])}
                    disabled={busy !== null}
                    className="btn btn-ghost"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}

            {busy && (
              <p className="text-sm text-accent-strong" aria-live="polite">
                {busy}
              </p>
            )}
            {errors.map((err) => (
              <p key={err} className="text-error text-sm" role="alert">
                {err}
              </p>
            ))}
            {fallbackUrl && (
              <a
                href={fallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="link text-sm"
              >
                Tap to open the file
              </a>
            )}

            {files.length === 0 ? (
              <EmptyState title="No files yet" compact>
                Upload PDFs or scan pages with your camera. PDFs only, up to
                25 MB each.
              </EmptyState>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {files.map((f) => (
                  <FileItem key={f.id} file={f} onView={view} />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}

// The "Case Files" cell: a count that opens the case's file manager.
export function CaseFiles({
  caseId,
  caseTitle,
  files,
  enabled,
}: {
  caseId: string;
  caseTitle: string;
  files: CaseFileRow[];
  enabled: boolean;
}) {
  const [open, setOpen] = useState(false);

  if (!enabled) {
    return (
      <span
        className="badge badge-neutral"
        title="Add SUPABASE_SERVICE_ROLE_KEY on the server to turn on Case Files."
      >
        Not set up
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          reportClient("add-files-onClick", caseId.slice(0, 8));
          setOpen(true);
        }}
        className="btn btn-sm btn-soft"
      >
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path
            d="M10.5 4.5 5.4 9.6a1.5 1.5 0 0 0 2.1 2.1l5.3-5.3a3 3 0 0 0-4.2-4.2L3.2 7.6a4.5 4.5 0 0 0 6.4 6.4l4.4-4.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
        {files.length === 0
          ? "Add files"
          : `${files.length} file${files.length === 1 ? "" : "s"}`}
      </button>
      {open && (
        <CaseFilesDialog
          caseId={caseId}
          caseTitle={caseTitle}
          files={files}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
