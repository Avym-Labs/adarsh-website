import { describe, expect, it } from "vitest";
import { createStaffSchema, teamSettingsSchema } from "./team-schema";

const validBaseStaff = {
  name: "Asha Patel",
  category: "secondary" as const,
  subject: "Mathematics",
  qualification: "M.Sc., B.Ed.",
  joining_year: 2018,
  previous_experience: 2,
  photo_url: "https://example.com/staff/asha.webp",
  bio: "Senior mathematics teacher.",
  is_active: true,
};

describe("createStaffSchema", () => {
  const schema = createStaffSchema(2026);

  it("accepts a valid teaching staff profile", () => {
    const result = schema.safeParse(validBaseStaff);
    expect(result.success).toBe(true);
  });

  it("defaults omitted previous_experience to 0", () => {
    const { previous_experience: _omitted, ...withoutPreviousExperience } = validBaseStaff;
    void _omitted;
    const result = schema.safeParse(withoutPreviousExperience);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.previous_experience).toBe(0);
    }
  });

  it("treats cleared numeric input (NaN from valueAsNumber) for optional previous_experience as 0", () => {
    // Regression: StaffForm registers previous_experience with { valueAsNumber: true } without required,
    // so clearing the input yields NaN.
    const result = schema.safeParse({
      ...validBaseStaff,
      previous_experience: Number.NaN,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.previous_experience).toBe(0);
    }
  });

  it("requires subject for higher_secondary and secondary staff, but not clerical or helper", () => {
    expect(
      schema.safeParse({ ...validBaseStaff, category: "secondary", subject: "   " }).success,
    ).toBe(false);
    expect(
      schema.safeParse({ ...validBaseStaff, category: "higher_secondary", subject: "" }).success,
    ).toBe(false);
    expect(
      schema.safeParse({ ...validBaseStaff, category: "clerical", subject: "" }).success,
    ).toBe(true);
    expect(
      schema.safeParse({ ...validBaseStaff, category: "helper", subject: "" }).success,
    ).toBe(true);
  });

  it("rejects unsafe photo URLs and out-of-range joining years", () => {
    expect(
      schema.safeParse({ ...validBaseStaff, photo_url: "javascript:alert(1)" }).success,
    ).toBe(false);
    expect(schema.safeParse({ ...validBaseStaff, joining_year: 1949 }).success).toBe(false);
    expect(schema.safeParse({ ...validBaseStaff, joining_year: 2027 }).success).toBe(false);
  });
});

describe("teamSettingsSchema", () => {
  it("accepts integers between 1 and 10000 and rejects NaN/out-of-range", () => {
    expect(teamSettingsSchema.safeParse({ avg_students_per_year: 1 }).success).toBe(true);
    expect(teamSettingsSchema.safeParse({ avg_students_per_year: 10000 }).success).toBe(true);
    expect(teamSettingsSchema.safeParse({ avg_students_per_year: 0 }).success).toBe(false);
    expect(teamSettingsSchema.safeParse({ avg_students_per_year: 10001 }).success).toBe(false);
    expect(teamSettingsSchema.safeParse({ avg_students_per_year: Number.NaN }).success).toBe(false);
  });
});
