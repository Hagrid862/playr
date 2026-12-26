import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useId } from 'react';
import { blurAfterClick } from '@/lib/blur-after-click';

interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps {
  label: string;
  placeholder?: string;
  value: string;
  options: SelectOption[];
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}

export function SelectField({
  label,
  placeholder = 'Select',
  value,
  options,
  error,
  disabled = false,
  onChange,
  onBlur,
}: SelectFieldProps) {
  const id = useId();
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        disabled={disabled}
        value={value === '' ? undefined : value}
        onValueChange={(val) => {
          onChange(val);
          onBlur();
        }}
      >
        <SelectTrigger
          id={id}
          type="button"
          tabIndex={0}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          className={`w-full pointer-coarse:data-[size=default]:h-11 ${error ? 'border-destructive focus-visible:ring-destructive/50' : ''}`}
          onBlur={(e) => blurAfterClick(e.currentTarget, onBlur)}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectGroup>
            {options.map((option) => (
              <SelectItem
                key={option.value}
                value={option.value}
                className="pointer-coarse:min-h-11"
              >
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
