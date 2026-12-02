"use client";

import { Icon } from "@/components/icons";
import { shareWithImage } from "@/core/share-with-image";
import { whatsappLink } from "@/core/whatsapp";

/** WhatsApp button that sends an image (the month topics cover) together with the message. */
export function WhatsappCoverButton({
  phone,
  text,
  imageSrc,
  fileName,
  children,
  className = "btn-ghost btn-sm",
}: {
  phone?: string;
  text: string;
  imageSrc: string;
  fileName: string;
  children: React.ReactNode;
  className?: string;
}) {
  const whatsappUrl = whatsappLink(phone, text);
  const send = () =>
    shareWithImage({
      text,
      whatsappUrl,
      fileName,
      loadImage: async () => {
        const res = await fetch(imageSrc);
        if (!res.ok) throw new Error(`Cover not loaded: ${res.status}`);
        return res.blob();
      },
      canShare: (data) => typeof navigator.canShare === "function" && navigator.canShare(data),
      share: (data) => navigator.share(data),
      copyText: (value) => navigator.clipboard.writeText(value),
      openUrl: (url) => window.open(url, "_blank", "noopener,noreferrer"),
    });

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={send} className={className}>
        <Icon name="chat" className="h-3.5 w-3.5" />
        {children}
      </button>
      <a href={imageSrc} download={fileName} className="btn-ghost btn-sm" title="Para adjuntarla a mano si WhatsApp abre sin la imagen">
        <Icon name="download" className="h-3.5 w-3.5" />
        Carátula
      </a>
    </span>
  );
}
