import { describe, expect, it } from "vitest";
import { dateKey, selectMemory, validReflection } from "../supabase/functions/sc-daily-memory/selection";
import { prepareMemoryDraft, takeMemoryDraft } from "@/lib/client/memory-draft";

const day = "2026-12-28";
function note(id: string, date: string, tags: string[] = [], referencias: string[] = []) {
  return { id, created_at: date + "T12:00:00Z", tags, referencias };
}
const old = note("a", "2026-01-01");
const related = note("b", "2026-11-01", ["fé"], ["João 14:1"]);
const today = note("c", day, ["fé"]);
const notes = [old, related, today];
const seen = { note_id: "b", day: "2026-11-28", useful: null };

describe("Pro daily memory", () => {
  it("uses the local calendar and excludes today's notes", () => {
    expect(dateKey(Date.parse("2026-12-28T02:00Z"), 180)).toBe("2026-12-27");
    expect(selectMemory([today], [], [], day, 0)).toBeNull();
  });
  it("prefers evidence from the last week and links only newer notes", () => {
    for (const recent of [today, note("c", day, [], ["João 14:1"])]) {
      expect(selectMemory([old, related, recent], [], [], day, 0)).toEqual({ note_id: "b", related_id: "c" });
    }
    expect(selectMemory(notes, [{a:"c",b:"a",tipo:"semantica",peso:1}], [], day, 0)?.note_id).toBe("a");
    expect(selectMemory([related, note("d","2026-12-21",["fé"])], [], [], day, 0)?.related_id).toBeNull();
  });
  it("respects 30 days when possible and rotates a small library", () => {
    expect(selectMemory(notes, [], [seen], day, 0)?.note_id).toBe("a");
    expect(selectMemory(notes, [], [{...seen,day:"2026-11-27"}], day, 0)?.note_id).toBe("b");
    expect(selectMemory(notes, [], [seen,{...seen,note_id:"a",day:"2026-12-27"}], day, 0)?.note_id).toBe("b");
    expect(selectMemory([related], [], [seen], day, 0)?.note_id).toBe("b");
  });
  it("varies themes after a negative rating", () => {
    const pool = [related, note("d","2026-10-01",["fé"]),note("e","2026-11-01",["paz"])];
    expect(selectMemory(pool, [], [seen], day, 0)?.note_id).toBe("d");
    expect(selectMemory(pool, [], [{...seen,useful:false}], day, 0)?.note_id).toBe("e");
  });
  it("accepts only short plain text and one question", () => {
    expect(validReflection({context:"Confiança e espera.",question:"O que mudou?"})).toBe(true);
    for (const question of ["Como? Por quê?", "**texto**?", "x".repeat(190)+"?", ""]) {
      expect(validReflection({context:"Test",question})).toBe(false);
    }
  });
  it("hands a draft off once, only to its owner", () => {
    prepareMemoryDraft("a","private");
    expect(takeMemoryDraft("b")).toBe("");
    prepareMemoryDraft("a","private");
    expect(takeMemoryDraft("a")).toBe("private");
    expect(takeMemoryDraft("a")).toBe("");
  });
});
