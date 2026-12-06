import { describe, expect, it } from "vitest";
import { formatTodo, type TodoWine } from "./cellar-todo";

const full: TodoWine = { winery: "Tel", name: "Barbera", grape: "ברברה", country: "ישראל", region: "", photo: true, vintages: [{ year: 2025, window: true, price: true }] };

describe("formatTodo", () => {
  it("says so when nothing is empty", () => {
    expect(formatTodo([full])).toContain("Nothing that can be looked up is empty");
  });
  it("lists each kind of gap and tells the AI to go on without asking", () => {
    const out = formatTodo([full, { ...full, name: "Syrah", photo: false, grape: "", vintages: [{ year: 2023, window: false, price: false }] }]);
    expect(out).toContain("without a label photo: 1 (Tel – Syrah)");
    expect(out).toContain("without a drinking window: 1 (Tel – Syrah 2023)");
    expect(out).toContain("without a price: 1 (Tel – Syrah 2023)");
    expect(out).toContain("without a grape: 1 (Tel – Syrah)");
    expect(out).not.toContain("country or region");
    expect(out).toContain("without asking");
  });
  it("shows a long list short", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ ...full, name: `W${i}`, photo: false }));
    expect(formatTodo(many)).toContain("without a label photo: 12 (");
    expect(formatTodo(many)).toContain("; …)");
  });
});
