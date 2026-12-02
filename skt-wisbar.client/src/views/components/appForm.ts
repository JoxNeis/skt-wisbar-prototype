// enterract useForm wired to the controllers: Indonesian required message, and a failed save puts each
// validation message on its own field (the codes are "Entity.Field.Problem", the same as the backend).
import { useForm, type FormErrors, type FormValues } from 'enterract';
import { AppError } from '@/managers/AppError';
import { MessageManager } from '@/managers/MessageManager';
import { useCommand } from './hooks';

/** The field messages of a failed save, for the fields this form has. */
export function fieldErrorsOf(error: AppError, fields: readonly string[]): Record<string, string> {
  const codes = (error.data as { codes?: string[] } | null)?.codes ?? [error.code];
  const out: Record<string, string> = {};
  for (const code of codes) {
    const parts = code.split('.');
    if (parts.length < 3) continue;
    const segment = parts[parts.length - 2];
    const field = segment.charAt(0).toLowerCase() + segment.slice(1);
    if (fields.includes(field) && !out[field]) out[field] = MessageManager.text(code);
  }
  return out;
}

export function useAppForm<V extends FormValues, R>({ initialValues, required, save, success, onSaved }: {
  initialValues: V;
  required?: readonly (keyof V & string)[];
  /** Calls the controller. */
  save: (values: V) => Promise<R>;
  /** Toast after a successful save. */
  success?: string;
  onSaved?: (result: R, values: V) => void;
}) {
  const { run, pending } = useCommand();
  const form = useForm<V>({
    initialValues, required, requiredMessage: () => 'Wajib diisi',
    onSubmit: async (values, { setErrors, reset }) => {
      const result = await run(() => save(values), success, { onError: e => setErrors(fieldErrorsOf(e, Object.keys(values)) as FormErrors<V>) });
      if (result === null) return;
      reset(values);
      onSaved?.(result, values);
    },
  });
  return { form, pending };
}
