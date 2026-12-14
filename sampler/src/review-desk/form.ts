import {
  useForm,
  type FieldPath,
  type FieldValues,
  type UseFormProps,
  type UseFormRegister,
} from 'react-hook-form'

/** A desk form, checked as the `ux` skill's input rule says: a field is
 *  checked when it loses focus and again on submit, never while it is typed
 *  into, but one already marked invalid re-checks on each change, so its
 *  error clears the moment it is fixed. A `Controller`'s field calls
 *  `recheck(name)` from its own change. */
export function useDeskForm<T extends FieldValues>(props: UseFormProps<T>) {
  const form = useForm<T>({
    ...props,
    mode: 'onBlur',
    reValidateMode: 'onBlur',
  })
  const recheck = (name: FieldPath<T>) => {
    if (form.getFieldState(name).invalid) void form.trigger(name)
  }
  const register: UseFormRegister<T> = (name, options) =>
    form.register(name, {
      ...options,
      onChange: (event) => {
        options?.onChange?.(event)
        recheck(name)
      },
    })
  return { ...form, register, recheck }
}
