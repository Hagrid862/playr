import { EmptyState } from '@/components/app/EmptyState';
import { Button } from '@/components/ui/button';
import { CompassIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';

export function NotFound() {
  return (
    <EmptyState
      icon={CompassIcon}
      title="Page not found"
      description="This page does not exist or has moved."
    >
      <Button asChild>
        <Link to="/app">Back to Home</Link>
      </Button>
    </EmptyState>
  );
}
