import { TextAreaField, TextField } from '@/components/form';
import { Button } from '@/components/ui/button';
import { CameraIcon, CircleNotchIcon, PlusIcon } from '@phosphor-icons/react';
import { CreateLibraryArtistRequest, CreateLibraryArtistRequestSchema } from '@repo/contracts';
import { useForm } from '@tanstack/react-form';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Separator } from '../ui/separator';
import { clickableProps } from '@/lib/clickable-props';

interface CreateArtistFormProps {
  isLoading: boolean;
  serverErrors?: Partial<Record<keyof CreateLibraryArtistRequest, string>>;
  onSubmit: (values: CreateLibraryArtistRequest, avatarFile?: File) => Promise<void>;
  /** @internal When false, file input is not rendered. Used by tests to cover ref-null branch. */
  _testHideFileInput?: boolean;
}

/**
 * Zod validation helper for TanStack Form.
 * Maps Zod issues to the flat error object format expected by form-level validators.
 */
const validateWithZod = (value: CreateLibraryArtistRequest) => {
  const result = CreateLibraryArtistRequestSchema.safeParse(value);
  if (result.success) return undefined;

  const errors: Record<string, string> = {};
  result.error.issues.forEach((issue) => {
    const path = issue.path[0] as string;
    if (path && !errors[path]) {
      errors[path] = issue.message;
    }
  });
  return errors;
};

export function CreateArtistForm({
  isLoading,
  serverErrors,
  onSubmit,
  _testHideFileInput = false,
}: CreateArtistFormProps) {
  const [avatarFile, setAvatarFile] = useState<File>();
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [isDragging, setIsDragging] = useState(false);
  const [isFormatModalOpen, setIsFormatModalOpen] = useState(false);
  const [isMultipleFilesModalOpen, setIsMultipleFilesModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm({
    defaultValues: {
      name: '',
      description: '',
    } as CreateLibraryArtistRequest,
    validators: {
      onChange: ({ value }) => validateWithZod(value),
    },
    onSubmit: async ({ value }) => {
      await onSubmit(value, avatarFile);
    },
  });

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrl(objectUrl);
    } else {
      setAvatarFile(undefined);
      setPreviewUrl(undefined);
    }
  };

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    let dragCounter = 0;

    const handleDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounter++;
      if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) {
        setIsDragging(true);
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter === 0) {
        setIsDragging(false);
      }
    };

    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDragging(false);

      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        if (e.dataTransfer.files.length > 1) {
          setIsMultipleFilesModalOpen(true);
          return;
        }

        const file = e.dataTransfer.files[0];
        if (file.type.startsWith('image/')) {
          setAvatarFile(file);
          const objectUrl = URL.createObjectURL(file);
          setPreviewUrl(objectUrl);

          if (fileInputRef.current) {
            const dataTransfer = new DataTransfer();
            dataTransfer.items.add(file);
            fileInputRef.current.files = dataTransfer.files;
          }
        } else {
          setIsFormatModalOpen(true);
        }
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleDrop);
    };
  }, []);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
      className="flex flex-col gap-8"
    >
      {isDragging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="rounded-xl border-2 border-dashed border-primary bg-primary/10 p-12 text-center shadow-lg">
            <h2 className="text-2xl font-bold text-primary">Drop avatar image here</h2>
            <p className="mt-2 text-muted-foreground">Release to set the profile picture</p>
          </div>
        </div>
      )}

      <Dialog open={isMultipleFilesModalOpen} onOpenChange={setIsMultipleFilesModalOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Too Many Files</DialogTitle>
            <DialogDescription>
              You can only upload one an avatar picture at a time. Please drop exactly one image
              file.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button onClick={() => setIsMultipleFilesModalOpen(false)}>OK</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isFormatModalOpen} onOpenChange={setIsFormatModalOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Invalid File Format</DialogTitle>
            <DialogDescription>
              The file you dropped is not a supported image format. Please upload an image file.
              Supported formats typically include JPG, PNG, WEBP, etc.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button onClick={() => setIsFormatModalOpen(false)}>OK</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex flex-col md:flex-row gap-10">
        <div className="flex flex-col items-center gap-3">
          {!_testHideFileInput && (
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/*"
              className="hidden"
            />
          )}
          <div
            {...clickableProps(handleAvatarClick)}
            aria-label={previewUrl ? 'Change photo' : 'Upload photo'}
            className="group relative w-32 h-32 rounded-full bg-muted border-2 border-dashed border-border flex items-center justify-center overflow-hidden hover:border-primary/50 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Avatar preview"
                className="w-full h-full object-cover group-hover:opacity-40 transition-opacity"
              />
            ) : (
              <CameraIcon
                size={40}
                className="text-muted-foreground group-hover:text-primary transition-colors"
                weight="duotone"
              />
            )}
            <div className="absolute inset-0 bg-background/60 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 flex items-center justify-center transition-opacity text-[10px] text-foreground font-medium uppercase tracking-wider">
              {previewUrl ? 'Change Photo' : 'Upload Photo'}
            </div>
          </div>
          <span className="text-xs text-muted-foreground font-medium uppercase tracking-widest">
            Avatar
          </span>
        </div>

        <div className="flex-1 flex flex-col gap-4">
          <form.Field name="name">
            {(field) => (
              <TextField
                label="Artist Name"
                placeholder="e.g. Kurt Cobain"
                value={field.state.value}
                error={
                  field.state.meta.isTouched
                    ? (field.state.meta.errors[0] as unknown as string) ||
                      (form.state.errors[0] as Record<string, string>)?.[field.name]
                    : serverErrors?.name
                }
                onChange={field.handleChange}
                onBlur={field.handleBlur}
              />
            )}
          </form.Field>

          <form.Field
            name="description"
            validators={{
              onChange: ({ value }) => {
                if (value && value.length > 2048) {
                  return 'Description must be 2048 characters or less';
                }
                return undefined;
              },
            }}
          >
            {(field) => (
              <TextAreaField
                label="Description"
                placeholder="Tell something about the artist..."
                value={field.state.value || ''}
                error={
                  field.state.meta.isTouched
                    ? (field.state.meta.errors[0] as unknown as string) ||
                      (form.state.errors[0] as Record<string, string>)?.[field.name]
                    : serverErrors?.description
                }
                onChange={field.handleChange}
                onBlur={field.handleBlur}
                className="min-h-32"
              />
            )}
          </form.Field>
        </div>
      </div>

      <Separator />

      <form.Subscribe
        selector={(state) => [state.canSubmit, state.isSubmitting, state.values.name] as const}
      >
        {([canSubmit, isSubmitting, name]) => (
          <div className="flex items-center justify-between w-full">
            <Button asChild variant="secondary" type="button" className="min-w-32">
              <Link to="/app/library/artists">Cancel</Link>
            </Button>
            <Button
              type="submit"
              disabled={Boolean(
                !canSubmit || isLoading || isSubmitting || !name || name.length === 0,
              )}
              className="min-w-32 group"
            >
              {isLoading || isSubmitting ? (
                <>
                  <CircleNotchIcon className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <PlusIcon className="mr-2 h-4 w-4 transition-transform group-hover:rotate-90" />
                  Create Artist
                </>
              )}
            </Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  );
}
