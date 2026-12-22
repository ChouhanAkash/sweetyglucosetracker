import { ChevronLeft, ChevronRight } from 'lucide-react';

function Pagination({ pagination, onPageChange, loading = false }) {
  if (!pagination || pagination.totalRecords === 0) return null;

  const { page, totalPages, totalRecords, limit } = pagination;
  const startItem = (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, totalRecords);

  const isFirstPage = page <= 1;
  const isLastPage = page >= totalPages;

  return (
    <div className="pagination-bar" aria-label="Pagination">
      <span className="pagination-info">
        Showing <strong>{startItem}–{endItem}</strong> of{' '}
        <strong>{totalRecords}</strong> readings
      </span>

      <div className="pagination-controls">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={isFirstPage || loading}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={16} />
          Previous
        </button>

        <span className="pagination-page">
          Page <strong>{page}</strong> of <strong>{totalPages}</strong>
        </span>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={isLastPage || loading}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

export default Pagination;
