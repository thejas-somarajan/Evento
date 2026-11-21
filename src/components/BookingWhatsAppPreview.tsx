"use client";

import { Copy, ExternalLink } from "lucide-react";
import { useRef, useState } from "react";
import { Button, Modal, LinkButton } from "@/components/ui";
import { UserInputError } from "@/lib/errors";

export function BookingWhatsAppPreview({
  recipient,
  message,
  href,
  onClose,
}: {
  recipient: string;
  message: string;
  href: string;
  onClose: () => void;
}) {
  const preview = useRef<HTMLTextAreaElement>(null);
  const [copyStatus, setCopyStatus] = useState("");

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      setCopyStatus("");
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setCopyStatus("The message is selected. Copy it to paste into WhatsApp.");
      throw new UserInputError(
        "We couldn’t copy automatically. Copy the selected message instead.",
      );
    }
  }

  return (
    <Modal title="Share on WhatsApp" onClose={onClose} wide>
      <div className="space-y-3">
        <p className="text-sm text-muted">
          To <strong className="text-ink">{recipient}</strong>
        </p>
        <label
          htmlFor="whatsapp-message"
          className="block text-sm font-semibold"
        >
          Message preview
        </label>
        <textarea
          id="whatsapp-message"
          ref={preview}
          readOnly
          value={message}
          rows={10}
          className="block w-full rounded-xl border border-line bg-paper p-3 text-base leading-relaxed text-ink"
        />
        <p className="text-sm text-muted">
          Review the message, then tap Send in WhatsApp.
        </p>
        <div className="flex flex-wrap gap-2">
          <LinkButton
            variant="success"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open WhatsApp <ExternalLink size={16} aria-hidden="true" />
          </LinkButton>
          <Button variant="secondary" onClick={copyMessage}>
            <Copy size={17} aria-hidden="true" />
            Copy message
          </Button>
        </div>
        <p role="status" className="text-sm text-muted">
          {copyStatus}
        </p>
      </div>
    </Modal>
  );
}
