import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './button';
import { Checkbox } from './checkbox';
import { Input } from './input';
import { Slider } from './slider';

// jsdom has no layout: these pin the coarse-pointer classes that give the 44px targets.
describe('touch targets', () => {
  it.each(['default', 'sm', 'lg', 'icon', 'icon-sm', 'icon-lg'] as const)(
    'makes a %s button at least 44px on touch screens',
    (size) => {
      render(<Button size={size}>Go</Button>);
      expect(screen.getByRole('button')).toHaveClass(
        'pointer-coarse:min-h-11',
        'pointer-coarse:min-w-11',
      );
    },
  );

  it.each(['xs', 'icon-xs'] as const)('widens only the hit area of a compact %s button', (size) => {
    render(<Button size={size}>Go</Button>);
    expect(screen.getByRole('button')).toHaveClass('pointer-coarse:after:min-h-11');
    expect(screen.getByRole('button')).not.toHaveClass('pointer-coarse:min-h-11');
  });

  it('keeps an absolutely placed compact button absolute', () => {
    render(
      <Button size="icon-xs" className="absolute">
        Go
      </Button>,
    );
    expect(screen.getByRole('button')).toHaveClass('absolute');
    expect(screen.getByRole('button')).not.toHaveClass('relative');
  });

  it('enlarges fields, checkboxes and sliders', () => {
    render(
      <>
        <Input aria-label="Name" />
        <Checkbox aria-label="Explicit" />
        <Slider aria-label="Volume" value={50} />
      </>,
    );
    expect(screen.getByRole('textbox')).toHaveClass('pointer-coarse:min-h-11');
    expect(screen.getByRole('checkbox')).toHaveClass('pointer-coarse:after:-inset-3.5');
    expect(screen.getByRole('slider')).toHaveClass('pointer-coarse:after:h-11');
  });
});
