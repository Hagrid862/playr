import { useMediaQuery } from '@/hooks/use-media-query';
import { useTheme } from 'next-themes';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import {
  CheckCircleIcon,
  InfoIcon,
  WarningIcon,
  XCircleIcon,
  SpinnerIcon,
} from '@phosphor-icons/react';

// Phones, portrait or landscape: a toast at the top would cover the header and its buttons.
const PHONE_QUERY = '(max-width: 767px), (max-height: 500px) and (pointer: coarse)';
// `--toast-bottom` is set where a player bar has to be cleared (styles.css). Account pages have
// none, and there a raised toast would sit on the form.
const PHONE_OFFSET = {
  bottom: 'var(--toast-bottom, calc(1rem + env(safe-area-inset-bottom, 0px)))',
};

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = 'system' } = useTheme();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const phoneProps: ToasterProps = isPhone
    ? { position: 'bottom-center', offset: PHONE_OFFSET, mobileOffset: PHONE_OFFSET }
    : {};

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      className="toaster group"
      icons={{
        success: <CheckCircleIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <WarningIcon className="size-4" />,
        error: <XCircleIcon className="size-4" />,
        loading: <SpinnerIcon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            'group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg group-[.toaster]:rounded-xl',
          description: 'group-[.toast]:text-muted-foreground',
          actionButton: 'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground',
          cancelButton: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground',
          error:
            'group-[.toaster]:bg-destructive group-[.toaster]:text-destructive-foreground group-[.toaster]:border-destructive',
          success:
            'group-[.toaster]:bg-primary group-[.toaster]:text-primary-foreground group-[.toaster]:border-primary',
        },
      }}
      {...props}
      {...phoneProps}
    />
  );
};

export { Toaster };
