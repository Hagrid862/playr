import { LoginRequest, LoginRequestSchema } from '@repo/contracts';
import { useCallback, useMemo, useState } from 'react';

export type FormData = LoginRequest;

export const useLoginForm = () => {
  const [formData, setFormData] = useState<FormData>({ email: '', password: '' });
  const [touched, setTouched] = useState<Partial<Record<keyof FormData, boolean>>>({});

  const handleChange = useCallback(<K extends keyof FormData>(field: K, value: FormData[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleBlur = useCallback((field: keyof FormData) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  }, []);

  const errors = useMemo(() => {
    const result = LoginRequestSchema.safeParse(formData);
    if (result.success) return {};

    const errs: Partial<Record<keyof FormData, string>> = {};
    result.error.issues.forEach((issue) => {
      errs[issue.path[0] as keyof FormData] ??= issue.message;
    });
    if (!formData.email) errs.email = 'Email is required';
    if (!formData.password) errs.password = 'Password is required';
    return errs;
  }, [formData]);

  const isFormValid = useMemo(() => Object.keys(errors).length === 0, [errors]);

  const handleSubmit = useCallback(() => {
    setTouched({ email: true, password: true });
    const result = LoginRequestSchema.safeParse(formData);
    return result.success ? result.data : null;
  }, [formData]);

  const getFieldError = useCallback(
    (field: keyof FormData) => (touched[field] ? errors[field] : undefined),
    [touched, errors],
  );

  return {
    formData,
    errors,
    touched,
    isFormValid,
    handleChange,
    handleBlur,
    handleSubmit,
    getFieldError,
  };
};
