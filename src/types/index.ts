export type ActionStatus = "idle" | "success" | "error";

/**
 * Shared result shape for server actions driven by `useActionState`.
 * `values` re-populates non-sensitive fields after a validation error.
 */
export interface FormState {
  status: ActionStatus;
  message?: string;
  fieldErrors?: Record<string, string[]>;
  values?: Record<string, string>;
}

export const initialFormState: FormState = { status: "idle" };

export function fieldError(
  state: FormState,
  field: string,
): string | undefined {
  return state.fieldErrors?.[field]?.[0];
}
