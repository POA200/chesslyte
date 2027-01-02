import { describe, expect, it } from "vitest";
import {
  plainTextForSpeech,
  sanToSpeech,
  stripSanFromText,
  textToSpeechText,
  truncateForSpeech,
} from "@/modules/voice-coach/notation";

describe("chess notation pronunciation", () => {
  it("speaks every piece move naturally", () => {
    expect(sanToSpeech("Nf3")).toBe("Knight to F3");
    expect(sanToSpeech("Bc4")).toBe("Bishop to C4");
    expect(sanToSpeech("Qh5")).toBe("Queen to H5");
    expect(sanToSpeech("Ke2")).toBe("King to E2");
    expect(sanToSpeech("Rd1")).toBe("Rook to D1");
  });

  it("handles captures, checks, mates, castling, and promotion", () => {
    expect(sanToSpeech("Nxf3")).toBe("Knight takes F3");
    expect(sanToSpeech("exd5")).toBe("E pawn takes D5");
    expect(sanToSpeech("Qg7#")).toBe("Queen to G7, checkmate");
    expect(sanToSpeech("Qh4+")).toBe("Queen to H4, check");
    expect(sanToSpeech("O-O")).toBe("Castle kingside");
    expect(sanToSpeech("O-O-O+")).toBe("Castle queenside, check");
    expect(sanToSpeech("e8=Q+")).toBe("Pawn to E8, promotes to Queen, check");
    expect(sanToSpeech("axb8=N")).toBe("A pawn takes B8, promotes to Knight");
  });

  it("ignores move annotations and disambiguation suffixes", () => {
    expect(sanToSpeech("Nbd2")).toBe("Knight to D2");
    expect(sanToSpeech("Nf3!")).toBe("Knight to F3");
    expect(sanToSpeech("Qxf7#!")).toBe("Queen takes F7, checkmate");
  });

  it("expands SAN moves inside prose while leaving words alone", () => {
    expect(textToSpeechText("Nf3 develops the knight.")).toBe(
      "Knight to F3 develops the knight.",
    );
    expect(textToSpeechText("Play 1. e4 e5 2. Nf3 Nc6.")).toBe(
      "Play 1. Pawn to E4 Pawn to E5 2. Knight to F3 Knight to C6.",
    );
  });

  it("treats squares in prose as coordinates rather than pawn moves", () => {
    expect(textToSpeechText("The bishop on c4 aims at f7.")).toBe(
      "The bishop on C4 aims at F7.",
    );
    expect(textToSpeechText("White's knight controls e5 and f7.")).toBe(
      "White's knight controls E5 and F7.",
    );
  });

  it("expands pawn moves in SAN chains that contain a piece move", () => {
    expect(textToSpeechText("Variation: e4 e5 Nf3 Nc6")).toBe(
      "Variation: Pawn to E4 Pawn to E5 Knight to F3 Knight to C6",
    );
    expect(textToSpeechText("The squares e4 e5 d4 d5 are central.")).toBe(
      "The squares E4 E5 D4 D5 are central.",
    );
  });

  it("strips SAN moves from practice guidance", () => {
    expect(
      stripSanFromText(
        "1.e4 e5 2.Nf3 Nc6 3.Bc4. White develops quickly and aims at f7.",
      ),
    ).toBe("White develops quickly and aims at f7.");
    expect(stripSanFromText("Be3 develops the bishop with tempo.")).toBe(
      "develops the bishop with tempo.",
    );
  });

  it("cleans Markdown and truncates long narration at sentence boundaries", () => {
    expect(
      plainTextForSpeech("## Plan\n\n- **Develop** pieces with `Nf3`.\n- Castle early."),
    ).toBe("Plan Develop pieces with Nf3. Castle early.");
    const long = `${"First sentence. ".repeat(40)}Final sentence.`;
    const trimmed = truncateForSpeech(long, 80);
    expect(trimmed.length).toBeLessThanOrEqual(80);
    expect(trimmed.endsWith(".")).toBe(true);
  });
});
