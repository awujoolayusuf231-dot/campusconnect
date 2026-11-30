import { useState } from "react";
import { MessageCircle, Share2 } from "lucide-react";
import type { PublicShareKind } from "./publicShare";

export function publicSharePath(kind: PublicShareKind, identifier: string): string {
  const path = kind === "opportunity" ? "opportunities"
    : kind === "study-note" ? "notes"
      : kind === "quiz" ? "quiz"
        : kind === "competition" ? "competitions"
          : "share/profile";
  return `/${path}/${encodeURIComponent(identifier)}`;
}

export function PublicShareButton({ kind, identifier, label = "Share" }: {
  kind: PublicShareKind;
  identifier: string;
  label?: string;
}) {
  const [status, setStatus] = useState("");

  async function share() {
    const url = `${window.location.origin}${publicSharePath(kind, identifier)}`;
    setStatus("");
    try {
      if (navigator.share) {
        await navigator.share({ title: "CampusConnect", url });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setStatus("Link copied.");
      } else {
        setStatus(`Share link: ${url}`);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Could not share this CampusConnect page.", error);
      setStatus("Could not share this page. Copy its address from the browser bar.");
    }
  }

  return (
    <span className="inline-flex flex-wrap items-start gap-2">
      <span className="inline-flex flex-col items-start">
        <button type="button" className="btn min-h-9 gap-1.5" onClick={() => void share()}>
          <Share2 size={15} aria-hidden="true" />{label}
        </button>
      {status && <span role="status" className="mt-1 max-w-64 break-all text-xs text-muted">{status}</span>}
      </span>
      <a
        className="btn min-h-9 gap-1.5"
        href={`https://wa.me/?text=${encodeURIComponent(`CampusConnect: ${window.location.origin}${publicSharePath(kind, identifier)}`)}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${kind === "quiz" ? "Challenge on" : "Share on"} WhatsApp`}
      >
        <MessageCircle size={15} aria-hidden="true" />{kind === "quiz" ? "Challenge on WhatsApp" : "WhatsApp"}
      </a>
    </span>
  );
}
