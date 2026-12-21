"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  actionDbError,
  actionError,
  actionSuccess,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { requireAdminRole } from "@/lib/admin/auth";
import { mergeTextTranslations } from "@/lib/i18n/content";
import { optionalHttpUrlSchema } from "@/lib/url";
import type { Json } from "@/types/database";

const classSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  kind: z.enum(["division", "grade"]),
  parent_id: z.union([z.literal(""), z.string().uuid()]),
  grade_level: z.coerce.number().int().min(1).max(12).optional(),
  description: z.string().trim().max(1000),
  display_order: z.coerce.number().int().min(0).max(100000),
  is_active: z.enum(["true", "false"]),
});

const streamSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  parent_kind: z.enum(["class", "stream"]),
  parent_id: z.string().uuid(),
  display_order: z.coerce.number().int().min(0).max(100000),
  is_active: z.enum(["true", "false"]),
});

const subjectSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  parent_kind: z.enum(["class", "stream", "subject"]),
  parent_id: z.string().uuid(),
  syllabus_url: optionalHttpUrlSchema,
  display_order: z.coerce.number().int().min(0).max(100000),
  is_active: z.enum(["true", "false"]),
});

function refreshClasses() {
  revalidatePath("/admin/classes");
  for (const locale of ["en", "gu", "hi"]) {
    revalidatePath(`/${locale}`);
    revalidatePath(`/${locale}/classes`);
  }
}

export async function saveClassAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const { supabase } = await requireAdminRole(["admin"]);

  const parsed = classSchema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    kind: formData.get("kind"),
    parent_id: formData.get("parent_id") ?? "",
    grade_level: formData.get("grade_level") || undefined,
    description: formData.get("description") ?? "",
    display_order: formData.get("display_order") ?? "0",
    is_active: formData.get("is_active") ?? "true",
  });
  if (!parsed.success) {
    return actionError("Provide a valid name, node type, grade level (1–12), and display order.");
  }
  if (parsed.data.kind === "grade" && (!parsed.data.parent_id || !parsed.data.grade_level)) {
    return actionError("Grades require a parent division and a grade level between 1 and 12.");
  }
  if (parsed.data.kind === "division" && (parsed.data.parent_id || parsed.data.grade_level)) {
    return actionError("Divisions cannot have a parent division or grade level.");
  }

  const { id, ...fields } = parsed.data;
  let existingTranslations: Json = {};
  if (id) {
    const { data: existing, error } = await supabase
      .from("classes")
      .select("kind, translations")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("Could not load class translations.", error);
      return actionError("Could not load this class before saving.");
    }
    if (!existing) {
      return actionError("This class node no longer exists.");
    }
    if (existing.kind === "division" && fields.kind === "grade") {
      const { count, error: childError } = await supabase
        .from("classes")
        .select("id", { count: "exact", head: true })
        .eq("parent_id", id);
      if (childError) {
        console.error("Could not check child grades.", childError);
        return actionError("Could not verify whether this division has child grades.");
      }
      if ((count ?? 0) > 0) {
        return actionError("Remove or reassign child grades before changing this division to a grade.");
      }
    }
    if (existing.kind === "grade" && fields.kind === "division") {
      const [streamsResult, subjectsResult] = await Promise.all([
        supabase.from("streams").select("id", { count: "exact", head: true }).eq("class_id", id),
        supabase.from("subjects").select("id", { count: "exact", head: true }).eq("class_id", id),
      ]);
      if (streamsResult.error || subjectsResult.error) {
        console.error(
          "Could not check child streams or subjects.",
          streamsResult.error ?? subjectsResult.error,
        );
        return actionError("Could not verify child streams or subjects for this grade.");
      }
      if ((streamsResult.count ?? 0) > 0 || (subjectsResult.count ?? 0) > 0) {
        return actionError(
          "Remove or reassign child streams and subjects before changing this grade to a division.",
        );
      }
    }
    existingTranslations = existing.translations;
  }

  if (fields.kind === "grade") {
    if (id && fields.parent_id === id) {
      return actionError("A class node cannot be its own parent division.");
    }
    const { data: parent, error: parentError } = await supabase
      .from("classes")
      .select("kind")
      .eq("id", fields.parent_id)
      .maybeSingle();
    if (parentError) {
      console.error("Could not verify the grade's parent division.", parentError);
      return actionError("Could not verify the grade's parent division.");
    }
    if (parent?.kind !== "division") {
      return actionError("A grade must belong to a division.");
    }
  }

  const row = {
    name: fields.name,
    kind: fields.kind,
    parent_id: fields.kind === "grade" ? fields.parent_id : null,
    grade_level: fields.kind === "grade" ? (fields.grade_level ?? null) : null,
    description: fields.description,
    translations: mergeTextTranslations(existingTranslations, formData, ["name", "description"]),
    display_order: fields.display_order,
    is_active: fields.is_active === "true",
  };
  const result = id
    ? await supabase.from("classes").update(row).eq("id", id).select("id").maybeSingle()
    : await supabase.from("classes").insert(row).select("id").maybeSingle();
  if (result.error) {
    console.error("Could not save class node.", result.error);
    return actionDbError(result.error, "Could not save the class node.", {
      duplicateMessage: "A grade with this name already exists under that division.",
      foreignKeyMessage: "The selected parent division no longer exists.",
      checkMessage: "Class hierarchy fields did not meet the required constraints.",
    });
  }
  if (!result.data) {
    return actionError("This class node no longer exists.");
  }

  refreshClasses();
  return actionSuccess(id ? "Class node updated." : "Class node added.");
}

export async function deleteClassAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const { supabase } = await requireAdminRole(["admin"]);
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return actionError("Invalid class node.");

  const { data, error } = await supabase
    .from("classes")
    .delete()
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not delete class node.", error);
    return actionDbError(error, "Could not delete this class node.", {
      foreignKeyMessage: "Could not delete this class. Remove its child grades first.",
    });
  }
  if (!data) return actionError("This class node no longer exists.");

  refreshClasses();
  return actionSuccess("Class node deleted.");
}

export async function saveStreamAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const { supabase } = await requireAdminRole(["admin"]);

  const parsed = streamSchema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    parent_kind: formData.get("parent_kind"),
    parent_id: formData.get("parent_id"),
    display_order: formData.get("display_order") ?? "0",
    is_active: formData.get("is_active") ?? "true",
  });
  if (!parsed.success) {
    return actionError("Provide a valid stream name, parent node, and display order.");
  }

  const { id, ...fields } = parsed.data;
  let existingTranslations: Json = {};
  if (id) {
    const { data: existing, error } = await supabase
      .from("streams")
      .select("translations")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("Could not load stream translations.", error);
      return actionError("Could not load this stream before saving.");
    }
    if (!existing) {
      return actionError("This stream no longer exists.");
    }
    existingTranslations = existing.translations;
  }

  if (fields.parent_kind === "class") {
    const { data: parentClass, error: parentError } = await supabase
      .from("classes")
      .select("kind")
      .eq("id", fields.parent_id)
      .maybeSingle();
    if (parentError) {
      console.error("Could not verify the stream's parent class.", parentError);
      return actionError("Could not verify the parent grade.");
    }
    if (!parentClass) {
      return actionError("The selected parent class no longer exists.");
    }
    if (parentClass.kind !== "grade") {
      return actionError("Streams attached to a class must belong to a grade, not a division.");
    }
  } else {
    const { data: streamRows, error: streamError } = await supabase
      .from("streams")
      .select("id, parent_id");
    if (streamError) {
      console.error("Could not verify the stream hierarchy.", streamError);
      return actionError("Could not verify the stream hierarchy.");
    }
    const parents = new Map((streamRows ?? []).map((row) => [row.id, row.parent_id]));
    if (!parents.has(fields.parent_id)) {
      return actionError("The selected parent stream no longer exists.");
    }
    if (id) {
      let parentId: string | null = fields.parent_id;
      const visited = new Set<string>();
      while (parentId) {
        if (parentId === id || visited.has(parentId)) {
          return actionError("A stream cannot be nested under itself or its descendants.");
        }
        visited.add(parentId);
        parentId = parents.get(parentId) ?? null;
      }
    }
  }

  const stream = {
    name: fields.name,
    translations: mergeTextTranslations(existingTranslations, formData, ["name"]),
    class_id: fields.parent_kind === "class" ? fields.parent_id : null,
    parent_id: fields.parent_kind === "stream" ? fields.parent_id : null,
    display_order: fields.display_order,
    is_active: fields.is_active === "true",
  };
  const result = id
    ? await supabase.from("streams").update(stream).eq("id", id).select("id").maybeSingle()
    : await supabase.from("streams").insert(stream).select("id").maybeSingle();
  if (result.error) {
    console.error("Could not save stream node.", result.error);
    return actionDbError(result.error, "Could not save the stream node.", {
      duplicateMessage: "A stream with this name already exists under that parent.",
      foreignKeyMessage: "The selected parent node is no longer available.",
      checkMessage: "Stream parent fields did not meet the required constraints.",
    });
  }
  if (!result.data) {
    return actionError("This stream node no longer exists.");
  }

  refreshClasses();
  return actionSuccess(id ? "Stream updated." : "Stream added.");
}

export async function deleteStreamAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const { supabase } = await requireAdminRole(["admin"]);
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return actionError("Invalid stream node.");

  const { data, error } = await supabase
    .from("streams")
    .delete()
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not delete stream node.", error);
    return actionDbError(error, "Could not delete this stream.", {
      foreignKeyMessage: "Could not delete this stream. Remove its children first.",
    });
  }
  if (!data) return actionError("This stream node no longer exists.");

  refreshClasses();
  return actionSuccess("Stream deleted.");
}

export async function saveSubjectAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const { supabase } = await requireAdminRole(["admin"]);

  const parsed = subjectSchema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    parent_kind: formData.get("parent_kind"),
    parent_id: formData.get("parent_id"),
    syllabus_url: formData.get("syllabus_url") ?? "",
    display_order: formData.get("display_order") ?? "0",
    is_active: formData.get("is_active") ?? "true",
  });
  if (!parsed.success) {
    return actionError(
      "Provide a valid subject name, parent node, display order, and http/https syllabus URL.",
    );
  }

  const { id, ...fields } = parsed.data;
  let existingTranslations: Json = {};
  if (id) {
    const { data: existing, error } = await supabase
      .from("subjects")
      .select("translations")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("Could not load subject translations.", error);
      return actionError("Could not load this subject before saving.");
    }
    if (!existing) {
      return actionError("This subject no longer exists.");
    }
    existingTranslations = existing.translations;
  }

  if (fields.parent_kind === "class") {
    const { data: parentClass, error: parentError } = await supabase
      .from("classes")
      .select("kind")
      .eq("id", fields.parent_id)
      .maybeSingle();
    if (parentError) {
      console.error("Could not verify the subject's parent class.", parentError);
      return actionError("Could not verify the parent grade.");
    }
    if (!parentClass) {
      return actionError("The selected parent class no longer exists.");
    }
    if (parentClass.kind !== "grade") {
      return actionError("Subjects attached to a class must belong to a grade, not a division.");
    }
  } else if (fields.parent_kind === "stream") {
    const { data: parentStream, error: parentError } = await supabase
      .from("streams")
      .select("id")
      .eq("id", fields.parent_id)
      .maybeSingle();
    if (parentError) {
      console.error("Could not verify the subject's parent stream.", parentError);
      return actionError("Could not verify the parent stream.");
    }
    if (!parentStream) {
      return actionError("The selected parent stream no longer exists.");
    }
  } else {
    const { data: subjectRows, error: subjectError } = await supabase
      .from("subjects")
      .select("id, parent_id");
    if (subjectError) {
      console.error("Could not verify the subject hierarchy.", subjectError);
      return actionError("Could not verify the subject hierarchy.");
    }
    const parents = new Map((subjectRows ?? []).map((row) => [row.id, row.parent_id]));
    if (!parents.has(fields.parent_id)) {
      return actionError("The selected parent subject no longer exists.");
    }
    if (id) {
      let parentId: string | null = fields.parent_id;
      const visited = new Set<string>();
      while (parentId) {
        if (parentId === id || visited.has(parentId)) {
          return actionError("A subject cannot be nested under itself or its descendants.");
        }
        visited.add(parentId);
        parentId = parents.get(parentId) ?? null;
      }
    }
  }

  const subject = {
    name: fields.name,
    translations: mergeTextTranslations(existingTranslations, formData, ["name"]),
    class_id: fields.parent_kind === "class" ? fields.parent_id : null,
    stream_id: fields.parent_kind === "stream" ? fields.parent_id : null,
    parent_id: fields.parent_kind === "subject" ? fields.parent_id : null,
    syllabus_url: fields.syllabus_url || null,
    display_order: fields.display_order,
    is_active: fields.is_active === "true",
  };
  const result = id
    ? await supabase.from("subjects").update(subject).eq("id", id).select("id").maybeSingle()
    : await supabase.from("subjects").insert(subject).select("id").maybeSingle();
  if (result.error) {
    console.error("Could not save subject node.", result.error);
    return actionDbError(result.error, "Could not save the subject node.", {
      duplicateMessage: "A subject with this name already exists under that parent.",
      foreignKeyMessage: "The selected parent node is no longer available.",
      checkMessage: "Subject fields did not meet the required constraints.",
    });
  }
  if (!result.data) {
    return actionError("This subject node no longer exists.");
  }

  refreshClasses();
  return actionSuccess(id ? "Subject updated." : "Subject added.");
}

export async function deleteSubjectAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const { supabase } = await requireAdminRole(["admin"]);
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return actionError("Invalid subject node.");

  const { data, error } = await supabase
    .from("subjects")
    .delete()
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not delete subject node.", error);
    return actionDbError(error, "Could not delete this subject.", {
      foreignKeyMessage: "Could not delete this subject. Remove its child subjects first.",
    });
  }
  if (!data) return actionError("This subject node no longer exists.");

  refreshClasses();
  return actionSuccess("Subject deleted.");
}
