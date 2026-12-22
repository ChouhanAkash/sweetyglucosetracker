import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Plus,
  Activity,
  TrendingUp,
  TrendingDown,
  ClipboardList,
  Pencil,
  Trash2,
  Droplet,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { readingsApi } from '../services/api';
import {
  getTodayString,
  formatDisplayDate,
  getGreeting,
  getGlucoseStatus,
} from '../utils/dateUtils';
import Navbar from '../components/Navbar';
import SummaryCard from '../components/SummaryCard';
import ReadingModal from '../components/ReadingModal';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import LoadingSpinner from '../components/LoadingSpinner';

const PAGE_SIZE = 20;

function DashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [readings, setReadings] = useState([]);
  const [todayReadings, setTodayReadings] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    totalRecords: 0,
    totalPages: 0,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [selectedReading, setSelectedReading] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const today = getTodayString();

  const fetchReadings = useCallback(
    async (pageToLoad = 1, isInitial = false) => {
      try {
        setFetchError('');
        if (isInitial) {
          setLoading(true);
        } else {
          setPageLoading(true);
        }

        const [pagedRes, todayRes] = await Promise.all([
          readingsApi.getAll({ page: pageToLoad, limit: PAGE_SIZE }),
          readingsApi.getAll({ date: today, limit: 4 }),
        ]);

        setReadings(pagedRes.data.readings || []);
        setPagination(
          pagedRes.data.pagination || {
            page: pageToLoad,
            limit: PAGE_SIZE,
            totalRecords: 0,
            totalPages: 0,
          }
        );
        setTodayReadings(todayRes.data.readings || []);
      } catch (err) {
        setFetchError(
          err.response?.data?.message || 'Could not load your readings.'
        );
      } finally {
        setLoading(false);
        setPageLoading(false);
      }
    },
    [today]
  );

  useEffect(() => {
    fetchReadings(currentPage, loading);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage]);

  const todaySummary = useMemo(() => {
    if (todayReadings.length === 0) {
      return { count: 0, average: null, highest: null, lowest: null };
    }
    const values = todayReadings.map((r) => r.glucose_value);
    const sum = values.reduce((acc, v) => acc + v, 0);
    return {
      count: todayReadings.length,
      average: Number((sum / todayReadings.length).toFixed(1)),
      highest: Math.max(...values),
      lowest: Math.min(...values),
    };
  }, [todayReadings]);

  // Combine today's readings and the current page for client-side duplicate hints
  const knownReadings = useMemo(() => {
    const byId = new Map();
    for (const r of [...todayReadings, ...readings]) {
      byId.set(r.id, r);
    }
    return Array.from(byId.values());
  }, [todayReadings, readings]);

  const handleOpenAdd = () => {
    setModalMode('add');
    setSelectedReading(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (reading) => {
    setModalMode('edit');
    setSelectedReading(reading);
    setModalOpen(true);
  };

  const handleSaveReading = async (payload) => {
    if (modalMode === 'edit' && selectedReading) {
      await readingsApi.update(selectedReading.id, payload);
      showToast('Reading updated successfully.', 'success');
    } else {
      await readingsApi.create(payload);
      showToast('Reading added successfully.', 'success');
    }
    setModalOpen(false);
    setSelectedReading(null);
    await fetchReadings(currentPage, false);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await readingsApi.remove(deleteTarget.id);
      showToast('Reading deleted.', 'success');
      setDeleteTarget(null);

      // Step back a page if we just deleted the last item on a non-first page
      const nextPage =
        readings.length === 1 && currentPage > 1
          ? currentPage - 1
          : currentPage;
      if (nextPage !== currentPage) {
        setCurrentPage(nextPage);
      } else {
        await fetchReadings(nextPage, false);
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || 'Could not delete reading.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="app-shell">
      <Navbar />

      <main className="page-container">
        <div className="page-header">
          <div>
            <h1 className="page-title">
              {getGreeting()}, {user?.name}
            </h1>
            <p className="page-subtitle">
              Track your blood glucose and stay informed about your daily health.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleOpenAdd}
          >
            <Plus size={18} />
            Add Reading
          </button>
        </div>

        {fetchError && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{fetchError}</span>
          </div>
        )}

        <section className="summary-grid" aria-label="Today's summary">
          <SummaryCard
            label="Today's Readings"
            value={todaySummary.count}
            unit="/ 4"
            icon={ClipboardList}
            hint={formatDisplayDate(today)}
          />
          <SummaryCard
            label="Today's Average"
            value={todaySummary.average}
            unit="mg/dL"
            icon={Activity}
            hint={todaySummary.count > 0 ? 'Calculated from today' : 'No readings yet'}
          />
          <SummaryCard
            label="Highest Reading"
            value={todaySummary.highest}
            unit="mg/dL"
            icon={TrendingUp}
            tone="warning"
            hint={todaySummary.count > 0 ? 'Peak today' : 'No readings yet'}
          />
          <SummaryCard
            label="Lowest Reading"
            value={todaySummary.lowest}
            unit="mg/dL"
            icon={TrendingDown}
            hint={todaySummary.count > 0 ? 'Lowest today' : 'No readings yet'}
          />
        </section>

        <section className="card">
          <div className="section-header">
            <div>
              <h2 className="section-title">Recent Readings</h2>
              <p className="section-subtitle">
                {pagination.totalRecords > 0
                  ? `${pagination.totalRecords} total ${
                      pagination.totalRecords === 1 ? 'reading' : 'readings'
                    } recorded`
                  : 'Your logged blood glucose entries will appear here'}
              </p>
            </div>
          </div>

          {loading ? (
            <LoadingSpinner message="Loading your readings..." />
          ) : readings.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <Droplet size={26} />
              </div>
              <h3 className="empty-title">No readings yet</h3>
              <p className="empty-text">
                Start tracking your daily health by adding your first blood glucose
                reading.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleOpenAdd}
              >
                <Plus size={18} />
                Add Your First Reading
              </button>
            </div>
          ) : (
            <>
              <div
                className="table-wrapper desktop-table"
                style={{ opacity: pageLoading ? 0.6 : 1 }}
              >
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Time Slot</th>
                      <th>Glucose Value</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {readings.map((reading) => {
                      const status = getGlucoseStatus(
                        reading.glucose_value,
                        reading.time_slot
                      );
                      return (
                        <tr key={reading.id}>
                          <td>{formatDisplayDate(reading.reading_date)}</td>
                          <td>
                            <span className="slot-badge">{reading.time_slot}</span>
                          </td>
                          <td>
                            <div className="glucose-value-cell">
                              <span className="glucose-number">
                                {reading.glucose_value}
                                <span className="glucose-unit-inline">mg/dL</span>
                              </span>
                              <span className={`glucose-pill ${status.tone}`}>
                                {status.label}
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="actions-cell">
                              <button
                                type="button"
                                className="icon-btn"
                                title="Edit reading"
                                aria-label={`Edit ${reading.time_slot} reading on ${reading.reading_date}`}
                                onClick={() => handleOpenEdit(reading)}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Delete reading"
                                aria-label={`Delete ${reading.time_slot} reading on ${reading.reading_date}`}
                                onClick={() => setDeleteTarget(reading)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div
                className="mobile-readings-list"
                style={{ opacity: pageLoading ? 0.6 : 1 }}
              >
                {readings.map((reading) => {
                  const status = getGlucoseStatus(
                    reading.glucose_value,
                    reading.time_slot
                  );
                  return (
                    <div key={reading.id} className="mobile-reading-item">
                      <div className="mobile-reading-top">
                        <span className="mobile-reading-date">
                          {formatDisplayDate(reading.reading_date)}
                        </span>
                        <span className="slot-badge">{reading.time_slot}</span>
                      </div>
                      <div className="mobile-reading-bottom">
                        <div className="glucose-value-cell">
                          <span className="glucose-number">
                            {reading.glucose_value}
                            <span className="glucose-unit-inline">mg/dL</span>
                          </span>
                          <span className={`glucose-pill ${status.tone}`}>
                            {status.label}
                          </span>
                        </div>
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Edit reading"
                            onClick={() => handleOpenEdit(reading)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            aria-label="Delete reading"
                            onClick={() => setDeleteTarget(reading)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <Pagination
                pagination={pagination}
                loading={pageLoading}
                onPageChange={(nextPage) => setCurrentPage(nextPage)}
              />
            </>
          )}
        </section>
      </main>

      <ReadingModal
        isOpen={modalOpen}
        mode={modalMode}
        initialReading={selectedReading}
        existingReadings={knownReadings}
        onClose={() => {
          setModalOpen(false);
          setSelectedReading(null);
        }}
        onSave={handleSaveReading}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Reading"
        message={
          deleteTarget
            ? `Are you sure you want to delete your ${deleteTarget.time_slot} reading (${deleteTarget.glucose_value} mg/dL) from ${formatDisplayDate(deleteTarget.reading_date)}?`
            : ''
        }
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default DashboardPage;
