import { describe, expect, it, vi } from "vitest";
import { shareWithImage } from "./share-with-image";

const image = new Blob(["jpg"], { type: "image/jpeg" });

function deps(over: Partial<Parameters<typeof shareWithImage>[0]> = {}) {
  return {
    text: "Hola!",
    whatsappUrl: "https://wa.me/549111?text=Hola!",
    fileName: "temas-del-mes.jpg",
    loadImage: vi.fn(async () => image),
    canShare: vi.fn(() => true),
    share: vi.fn(async () => undefined),
    copyText: vi.fn(async () => undefined),
    openUrl: vi.fn(),
    ...over,
  };
}

describe("send the month topics with the cover (phase 11 S1)", () => {
  it("shares the cover and the message together, and copies the message in case the app drops it", async () => {
    const share = vi.fn(async (data: ShareData) => void data);
    const d = deps({ share });
    expect(await shareWithImage(d)).toBe("shared");
    const data = share.mock.calls[0][0];
    expect(data.text).toBe("Hola!");
    expect(data.files?.[0].name).toBe("temas-del-mes.jpg");
    expect(data.files?.[0].type).toBe("image/jpeg");
    expect(d.copyText).toHaveBeenCalledWith("Hola!");
    expect(d.openUrl).not.toHaveBeenCalled();
  });

  it("without file sharing (most computers) opens WhatsApp with the text, as before", async () => {
    const d = deps({ canShare: vi.fn(() => false) });
    expect(await shareWithImage(d)).toBe("link");
    expect(d.openUrl).toHaveBeenCalledWith("https://wa.me/549111?text=Hola!");
    expect(d.share).not.toHaveBeenCalled();
  });

  it("closing the share sheet is not an error and opens nothing else", async () => {
    const d = deps({ share: vi.fn(async () => Promise.reject(new DOMException("cancel", "AbortError"))) });
    expect(await shareWithImage(d)).toBe("cancelled");
    expect(d.openUrl).not.toHaveBeenCalled();
  });

  it("falls back to the WhatsApp link when the cover cannot be loaded or shared", async () => {
    const noImage = deps({ loadImage: vi.fn(async () => Promise.reject(new Error("offline"))) });
    expect(await shareWithImage(noImage)).toBe("link");
    expect(noImage.openUrl).toHaveBeenCalledOnce();
    const failed = deps({ share: vi.fn(async () => Promise.reject(new Error("NotAllowedError"))) });
    expect(await shareWithImage(failed)).toBe("link");
    expect(failed.openUrl).toHaveBeenCalledOnce();
  });

  it("a clipboard failure does not stop the share", async () => {
    const d = deps({ copyText: vi.fn(async () => Promise.reject(new Error("denied"))) });
    expect(await shareWithImage(d)).toBe("shared");
  });
});
