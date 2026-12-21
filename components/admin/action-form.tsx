"use client";

import {
  createContext,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from "react";
import type { AdminActionState } from "@/lib/admin/action-state";

export type ActionFormContextValue = {
  isPending: boolean;
  uploading: boolean;
  registerUploadState: (id: string, isUploading: boolean) => void;
  resetSignal: number;
};

export const ActionFormContext = createContext<ActionFormContextValue | null>(null);

export function useActionFormContext() {
  return useContext(ActionFormContext);
}

const defaultInitialState: AdminActionState = {};

export type AdminActionHandler = (
  previousState: AdminActionState,
  formData: FormData,
) => Promise<AdminActionState>;

export type ActionFormProps = Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  action: AdminActionHandler;
  initialState?: AdminActionState;
  resetOnSuccess?: boolean;
  children: ReactNode;
};

export function ActionForm({
  action,
  initialState = defaultInitialState,
  resetOnSuccess = false,
  className,
  children,
  ...formProps
}: ActionFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isActionPending] = useActionState(action, initialState);
  const [isTransitionPending, startTransition] = useTransition();
  const [uploadingIds, setUploadingIds] = useState<Set<string>>(() => new Set());
  const [prevState, setPrevState] = useState(state);
  const [resetSignal, setResetSignal] = useState(0);

  if (state !== prevState) {
    setPrevState(state);
    if (resetOnSuccess && state.success) {
      setResetSignal((signal) => signal + 1);
    }
  }

  useEffect(() => {
    if (resetSignal > 0) {
      formRef.current?.reset();
    }
  }, [resetSignal]);

  const registerUploadState = useCallback((id: string, isUploading: boolean) => {
    setUploadingIds((prev) => {
      const has = prev.has(id);
      if (has === isUploading) return prev;
      const next = new Set(prev);
      if (isUploading) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const isPending = isActionPending || isTransitionPending;
  const uploading = uploadingIds.size > 0;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || uploading) return;

    const formData = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (
      (submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement) &&
      submitter.name
    ) {
      formData.append(submitter.name, submitter.value);
    }

    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <ActionFormContext.Provider
      value={{
        isPending,
        uploading,
        registerUploadState,
        resetSignal,
      }}
    >
      <form ref={formRef} onSubmit={handleSubmit} className={className} {...formProps}>
        {children}
        {state.error && (
          <p
            role="alert"
            className="col-span-full rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {state.error}
          </p>
        )}
        {state.success && (
          <p
            role="status"
            aria-live="polite"
            className="col-span-full rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700"
          >
            {state.success}
          </p>
        )}
      </form>
    </ActionFormContext.Provider>
  );
}
