/**
 * Sends a WhatsApp message with an image. A wa.me link only carries text, so when the device can share
 * files (phones, some computers) the image and the text go through the system share sheet, where the
 * person picks WhatsApp and the chat. The text is also copied, because some apps drop the caption.
 * Otherwise WhatsApp opens with the text, as before.
 */
export interface ShareWithImageDeps {
  text: string;
  whatsappUrl: string;
  fileName: string;
  loadImage: () => Promise<Blob>;
  canShare: (data: ShareData) => boolean;
  share: (data: ShareData) => Promise<void>;
  copyText: (text: string) => Promise<void>;
  openUrl: (url: string) => void;
}

export type ShareOutcome = "shared" | "cancelled" | "link";

export async function shareWithImage(deps: ShareWithImageDeps): Promise<ShareOutcome> {
  let data: ShareData;
  try {
    const blob = await deps.loadImage();
    data = { text: deps.text, files: [new File([blob], deps.fileName, { type: blob.type || "image/jpeg" })] };
  } catch {
    deps.openUrl(deps.whatsappUrl);
    return "link";
  }
  if (!deps.canShare(data)) {
    deps.openUrl(deps.whatsappUrl);
    return "link";
  }
  await deps.copyText(deps.text).catch(() => undefined);
  try {
    await deps.share(data);
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    deps.openUrl(deps.whatsappUrl);
    return "link";
  }
}
