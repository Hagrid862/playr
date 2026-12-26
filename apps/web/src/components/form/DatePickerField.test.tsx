import { customRender } from '@repo/testing/web';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DatePickerField } from './DatePickerField';

const screenSize = vi.hoisted(() => ({ compact: false }));
vi.mock('@/hooks/use-media-query', () => ({ useMediaQuery: () => screenSize.compact }));

function getDefaultProps() {
  return {
    label: 'Birth Date',
    value: undefined as Date | undefined,
    onChange: vi.fn(),
    onBlur: vi.fn(),
  };
}

describe('DatePickerField', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    screenSize.compact = false;
  });

  it('opens the month over the page on a small screen and closes once a day is picked', () => {
    screenSize.compact = true;
    const onChange = vi.fn();
    customRender(
      <DatePickerField {...getDefaultProps()} onChange={onChange} value={new Date(2000, 0, 1)} />,
    );

    fireEvent.keyDown(screen.getByRole('button', { name: /Jan 1, 2000/ }), { key: 'Enter' });
    expect(screen.getByRole('dialog', { name: 'Birth Date' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /January 15th, 2000/ }));

    expect(onChange).toHaveBeenCalledWith(new Date(2000, 0, 15));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  describe('rendering', () => {
    it('renders label', () => {
      customRender(<DatePickerField {...getDefaultProps()} />);
      expect(screen.getByText('Birth Date')).toBeInTheDocument();
    });

    it('renders placeholder when no value is provided', () => {
      customRender(<DatePickerField {...getDefaultProps()} />);
      expect(screen.getByText('Pick a date')).toBeInTheDocument();
    });

    it('renders formatted date when value is provided', () => {
      const date = new Date(2000, 0, 1);
      customRender(<DatePickerField {...getDefaultProps()} value={date} />);
      expect(screen.getByText('Jan 1, 2000')).toBeInTheDocument();
    });

    it('renders error message when error prop is provided', () => {
      customRender(<DatePickerField {...getDefaultProps()} error="Date is required" />);
      expect(screen.getByText('Date is required')).toBeInTheDocument();
    });

    it('marks the trigger invalid, which is what colours its border', () => {
      customRender(<DatePickerField {...getDefaultProps()} error="Date is required" />);
      expect(screen.getByRole('button')).toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('month shown on open', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 2, 10));
      return () => {
        vi.useRealTimers();
      };
    });

    const openCalendar = (props: Partial<Parameters<typeof DatePickerField>[0]> = {}) => {
      customRender(<DatePickerField {...getDefaultProps()} {...props} />);
      fireEvent.click(screen.getByRole('button'));
    };

    it('opens on the current month without a value', () => {
      openCalendar();
      expect(screen.getByRole('grid', { name: 'March 2026' })).toBeInTheDocument();
    });

    it('opens on the month of the selected value', () => {
      openCalendar({ value: new Date(1994, 8, 5) });
      expect(screen.getByRole('grid', { name: 'September 1994' })).toBeInTheDocument();
    });

    it('opens on emptyMonth without a value', () => {
      openCalendar({ emptyMonth: new Date(2000, 0) });
      expect(screen.getByRole('grid', { name: 'January 2000' })).toBeInTheDocument();
    });
  });

  describe('calendar interaction', () => {
    it('opens calendar and selects a date', async () => {
      const onChange = vi.fn();
      const onBlur = vi.fn();
      customRender(<DatePickerField {...getDefaultProps()} onChange={onChange} onBlur={onBlur} />);

      const trigger = screen.getByRole('button', { name: /pick a date/i });
      fireEvent.click(trigger);

      const dayButton = screen.getByText('15');
      fireEvent.click(dayButton);

      expect(onChange).toHaveBeenCalled();
      expect(onBlur).toHaveBeenCalled();
    });
  });

  describe('user input', () => {
    it('calls onBlur when trigger loses focus', () => {
      const onBlur = vi.fn();
      customRender(<DatePickerField {...getDefaultProps()} onBlur={onBlur} />);

      const trigger = screen.getByRole('button', { name: /pick a date/i });
      fireEvent.blur(trigger);

      expect(onBlur).toHaveBeenCalled();
    });
  });
});
