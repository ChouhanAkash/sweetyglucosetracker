import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Pagination from '../components/Pagination';
import MonthlyReadingsChart from '../components/MonthlyReadingsChart';

describe('Pagination component', () => {
  it('shows current page, total pages, and disables Previous on first page', () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        pagination={{ page: 1, limit: 20, totalRecords: 45, totalPages: 3 }}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText(/Showing/i)).toHaveTextContent('Showing 1–20 of 45 readings');
    expect(screen.getByText(/Page/i)).toHaveTextContent('Page 1 of 3');

    const prevBtn = screen.getByRole('button', { name: /previous/i });
    const nextBtn = screen.getByRole('button', { name: /next/i });

    expect(prevBtn).toBeDisabled();
    expect(nextBtn).not.toBeDisabled();

    fireEvent.click(nextBtn);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('disables Next button on last page and triggers Previous correctly', () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        pagination={{ page: 3, limit: 20, totalRecords: 45, totalPages: 3 }}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText(/Showing/i)).toHaveTextContent('Showing 41–45 of 45 readings');
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();

    const prevBtn = screen.getByRole('button', { name: /previous/i });
    expect(prevBtn).not.toBeDisabled();
    fireEvent.click(prevBtn);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('renders nothing when there are no records', () => {
    const { container } = render(
      <Pagination
        pagination={{ page: 1, limit: 20, totalRecords: 0, totalPages: 0 }}
        onPageChange={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });
});

describe('MonthlyReadingsChart component', () => {
  it('renders a friendly empty state when no readings exist', () => {
    render(
      <MonthlyReadingsChart
        title="Monthly Readings"
        readings={[]}
      />
    );
    expect(
      screen.getByText(
        'No readings available for this period. Start by adding your first reading.'
      )
    ).toBeInTheDocument();
  });

  it('renders chart container with legend when actual readings are provided', () => {
    const sampleReadings = [
      { id: 1, reading_date: '2026-12-01', time_slot: 'Morning (fasting)', glucose_value: 95 },
      { id: 2, reading_date: '2026-12-01', time_slot: 'After breakfast', glucose_value: 132 },
      { id: 3, reading_date: '2026-12-02', time_slot: 'Morning (fasting)', glucose_value: 98 },
    ];

    render(
      <MonthlyReadingsChart
        title="December Glucose Readings"
        readings={sampleReadings}
      />
    );

    expect(screen.getByTestId('monthly-glucose-chart')).toBeInTheDocument();
    expect(screen.getByText('December Glucose Readings')).toBeInTheDocument();
  });
});
