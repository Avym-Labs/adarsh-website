import { z } from "zod";

export const staffCategories = [
  "principal",
  "higher_secondary",
  "secondary",
  "clerical",
  "helper",
] as const;

export const teachingStaffCategories = ["principal", "higher_secondary", "secondary"] as const;
export const subjectStaffCategories = ["higher_secondary", "secondary"] as const;

export const staffFormFields = [
  "name",
  "category",
  "subject",
  "qualification",
  "joining_year",
  "previous_experience",
  "photo_url",
  "bio",
  "is_active",
] as const;

export type StaffFieldName = (typeof staffFormFields)[number];

export function createStaffSchema(currentYear: number) {
  return z
    .object({
      id: z.string().uuid().optional(),
      name: z.string().trim().min(2).max(120),
      category: z.enum(staffCategories),
      subject: z.string().trim().max(120),
      qualification: z.string().trim().min(2).max(240),
      joining_year: z.coerce.number().int().min(1950).max(currentYear),
      previous_experience: z.preprocess(
        (value) =>
          value === "" ||
          value === null ||
          value === undefined ||
          (typeof value === "number" && Number.isNaN(value))
            ? 0
            : value,
        z.coerce.number().int().min(0).max(80),
      ),
      photo_url: z
        .string()
        .trim()
        .min(1)
        .max(2000)
        .url()
        .refine((value) => /^https?:\/\//i.test(value)),
      bio: z.string().trim().max(1000),
      translations: z
        .object({
          gu: z
            .object({
              name: z.string().trim().max(120).optional(),
              subject: z.string().trim().max(120).optional(),
              qualification: z.string().trim().max(240).optional(),
              bio: z.string().trim().max(1000).optional(),
            })
            .optional(),
          hi: z
            .object({
              name: z.string().trim().max(120).optional(),
              subject: z.string().trim().max(120).optional(),
              qualification: z.string().trim().max(240).optional(),
              bio: z.string().trim().max(1000).optional(),
            })
            .optional(),
        })
        .optional(),
      is_active: z.boolean(),
    })
    .superRefine((staff, context) => {
      if (
        subjectStaffCategories.some((category) => category === staff.category) &&
        !staff.subject
      ) {
        context.addIssue({
          code: "custom",
          path: ["subject"],
          message: "Add a subject for teaching staff.",
        });
      }
    });
}

export type StaffFormInput = z.input<ReturnType<typeof createStaffSchema>>;
export type StaffFormValues = z.output<ReturnType<typeof createStaffSchema>>;

export const teamSettingsSchema = z.object({
  avg_students_per_year: z.number().int().min(1).max(10000),
});

export type TeamSettingsValues = z.infer<typeof teamSettingsSchema>;
