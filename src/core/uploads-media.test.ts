import { describe, expect, it } from "vitest";
import { contentDispositionForFileId, detectFile, isFileId, mimeForFileId } from "./uploads";
import { ANY_FILE_ACCEPT } from "./upload-limits";

const bytes = (...parts: Array<string | number[]>) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...Buffer.from(p, "latin1")] : p)).concat(Array(64).fill(0)));

describe("audio and video too (phase 11 S22)", () => {
  it("recognizes MP3 (with or without a tag), WAV, OGG, M4A, MP4 and MOV by their content", () => {
    expect(detectFile(bytes("ID3", [4, 0, 0]), "tema.mp3")?.ext).toBe("mp3");
    expect(detectFile(bytes([0xff, 0xfb, 0x90, 0x00]), "tema.mp3")?.ext).toBe("mp3");
    expect(detectFile(bytes("RIFF", [0, 0, 0, 0], "WAVE"), "tema.wav")?.ext).toBe("wav");
    expect(detectFile(bytes("OggS"), "tema.ogg")?.ext).toBe("ogg");
    expect(detectFile(bytes([0, 0, 0, 0x20], "ftypM4A "), "nota.m4a")?.ext).toBe("m4a");
    expect(detectFile(bytes([0, 0, 0, 0x20], "ftypisom"), "video.mp4")?.ext).toBe("mp4");
    expect(detectFile(bytes([0, 0, 0, 0x14], "ftypqt  "), "video.mov")?.ext).toBe("mov");
    expect(mimeForFileId("0b4f6c2e-1111-4222-8333-944455556666.mp3")).toBe("audio/mpeg");
  });

  it("an MP3 sync byte alone is not enough when the name is not .mp3, and a renamed HTML is still rejected", () => {
    expect(detectFile(bytes([0xff, 0xfb, 0x90, 0x00]), "algo.txt")).toBeNull();
    expect(detectFile(bytes("<html><script>x</script>"), "tema.mp3")).toBeNull();
    // An iPhone HEIC photo shares the "ftyp" box: it is not taken as a video.
    expect(detectFile(bytes([0, 0, 0, 0x18], "ftypheic"), "foto.heic")).toBeNull();
  });

  it("stores them as downloads, with ids the app accepts, and offers them in the file pickers", () => {
    const id = "0b4f6c2e-1111-4222-8333-944455556666.mp3";
    expect(isFileId(id)).toBe(true);
    expect(contentDispositionForFileId(id)).toBe("attachment");
    for (const ext of [".mp3", ".wav", ".m4a", ".ogg", ".mp4", ".mov"]) expect(ANY_FILE_ACCEPT).toContain(ext);
  });
});
