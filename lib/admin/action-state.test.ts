import { describe, expect, it } from "vitest";
import {
  actionDbError,
  actionError,
  actionSuccess,
  mapAdminDbError,
  type AdminDbErrorOptions,
} from "./action-state";

describe("admin action state helpers", () => {
  it("creates error and success states with optional extra fields and no cross-contamination", () => {
    const err = actionError("Could not save record.", { id: "post-1" });
    expect(err.error).toBe("Could not save record.");
    expect(err.success).toBeUndefined();
    expect(err.id).toBe("post-1");
    expect(typeof err.nonce).toBe("number");

    const ok = actionSuccess("Record saved.", { id: "post-2" });
    expect(ok.success).toBe("Record saved.");
    expect(ok.error).toBeUndefined();
    expect(ok.id).toBe("post-2");
    expect(typeof ok.nonce).toBe("number");
  });

  it("produces strictly increasing nonces across rapid consecutive calls", () => {
    const states = [
      actionError("err-1"),
      actionSuccess("ok-1"),
      actionDbError({ code: "23505" }, "fallback"),
      actionSuccess("ok-2"),
      actionError("err-2"),
    ];

    for (let i = 1; i < states.length; i++) {
      expect(states[i].nonce).toBeGreaterThan(states[i - 1].nonce!);
    }
  });

  it.each<{
    label: string;
    error: { code?: string; message?: string } | null | undefined;
    fallback: string;
    options?: AdminDbErrorOptions;
    expected: string;
  }>([
    {
      label: "23505 default duplicate message",
      error: { code: "23505", message: "duplicate key value violates unique constraint" },
      fallback: "Generic fallback",
      expected: "A record with these details already exists.",
    },
    {
      label: "23505 custom duplicate message",
      error: { code: "23505" },
      fallback: "Generic fallback",
      options: { duplicateMessage: "Choose a different slug." },
      expected: "Choose a different slug.",
    },
    {
      label: "23503 default foreign key message",
      error: { code: "23503", message: "violates foreign key constraint" },
      fallback: "Generic fallback",
      expected: "This record is linked to other items or references a missing item.",
    },
    {
      label: "23503 custom foreign key message",
      error: { code: "23503" },
      fallback: "Generic fallback",
      options: { foreignKeyMessage: "Delete child items first." },
      expected: "Delete child items first.",
    },
    {
      label: "23514 default check constraint message",
      error: { code: "23514", message: "violates check constraint" },
      fallback: "Generic fallback",
      expected: "One or more values do not meet the required constraints.",
    },
    {
      label: "23514 custom check constraint message",
      error: { code: "23514" },
      fallback: "Generic fallback",
      options: { checkMessage: "Invalid grade level." },
      expected: "Invalid grade level.",
    },
    {
      label: "unknown Postgres error code uses fallback without leaking raw message",
      error: { code: "42P01", message: "internal relation does not exist" },
      fallback: "Could not save item.",
      expected: "Could not save item.",
    },
    {
      label: "error object without code uses fallback",
      error: { message: "raw internal detail" },
      fallback: "Could not save item.",
      expected: "Could not save item.",
    },
    {
      label: "null error uses fallback",
      error: null,
      fallback: "Could not save item.",
      expected: "Could not save item.",
    },
    {
      label: "undefined error uses fallback",
      error: undefined,
      fallback: "Could not save item.",
      expected: "Could not save item.",
    },
  ])("mapAdminDbError handles $label", ({ error, fallback, options, expected }) => {
    expect(mapAdminDbError(error, fallback, options)).toBe(expected);
  });

  it("actionDbError wraps mapped DB errors into AdminActionState", () => {
    const first = actionDbError(
      { code: "23505" },
      "Fallback error.",
      { duplicateMessage: "Slug already exists." },
    );
    const second = actionDbError(undefined, "Fallback error.");

    expect(first.error).toBe("Slug already exists.");
    expect(first.success).toBeUndefined();
    expect(second.error).toBe("Fallback error.");
    expect(second.success).toBeUndefined();
    expect(second.nonce).toBeGreaterThan(first.nonce!);
  });
});
