import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/provider";
import { UsersPanel, type AdminUser } from "./users-panel";

// Only the buttons use it, after a tap; without this the import asks for keys.
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

const user: AdminUser = {
  user_id: "u1", display_name: "Dana", created_at: "2025-12-01T00:00:00Z", last_active: "2026-01-07T10:00:00Z",
  cellar_name: "Home", members: 1, bottles: 3, banned: false, is_admin: false, is_me: false,
};

describe("UsersPanel", () => {
  it("counts days from the server's time, not from the clock of the device", () => {
    const panel = createElement(UsersPanel, { users: [user], now: "2026-01-10T12:00:00Z" });
    const props = { locale: "en" } as React.ComponentProps<typeof I18nProvider>;
    expect(renderToString(createElement(I18nProvider, props, panel))).toContain("Active 3 days ago");
  });
});
