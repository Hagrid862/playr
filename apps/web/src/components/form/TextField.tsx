import { Field, FieldContent, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useId } from 'react';
import { blurAfterClick } from '@/lib/blur-after-click';
import { cn } from '@/lib/utils';

interface TextFieldProps {
  label: string;
  placeholder: string;
  type?: 'text' | 'email' | 'password' | 'number';
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  className?: string;
  autoComplete?: string;
  autoFocus?: boolean;
}

export function TextField({
  label,
  placeholder,
  type = 'text',
  value,
  error,
  onChange,
  onBlur,
  className,
  autoComplete,
  autoFocus,
}: TextFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <Field data-invalid={!!error} className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <FieldContent>
        <Input
          id={id}
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={(e) => blurAfterClick(e.currentTarget, onBlur)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            'pointer-coarse:h-11',
            error && 'border-destructive focus-visible:ring-destructive/50',
          )}
        />
      </FieldContent>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </Field>
  );
}
