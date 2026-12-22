import { useEffect, useState, useCallback } from 'react';
import {
  Calendar,
  Activity,
  TrendingUp,
  TrendingDown,
  ClipboardList,
  AlertCircle,
  BarChart3,
} from 'lucide-react';
import { reportsApi } from '../services/api';
import {
  getTodayString,
  formatDisplayDate,
  getGlucoseStatus,
} from '../utils/dateUtils';
import Navbar from '../components/Navbar';
import SummaryCard from '../components/SummaryCard';
import MonthlyReadingsChart from '../components/MonthlyReadingsChart';
import LoadingSpinner from '../components/LoadingSpinner';

const EMPTY_PERIOD_MESSAGE =
  'No readings available for this period. Start by adding your first reading.';

function ReportEmptyState() {
  return (
    <div className="card">
      <div className="empty-state">
        <div className="empty-icon">
          <BarChart3 size={24} />
        </div>
        <p className="empty-text">{EMPTY_PERIOD_MESSAGE}</p>
      </div>
    </div>
  );
}

function ReportsPage() {
  const today = getTodayString();
  const [selectedDate, setSelectedDate] = useState(today);
  const [daily, setDaily] = useState(null);
  const [mtd, setMtd] = useState(null);
  const [prevMonth, setPrevMonth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReports = useCallback(async (date) => {
    setLoading(true);
    setError('');
    try {
      const [dailyRes, mtdRes, prevRes] = await Promise.all([
        reportsApi.getDaily(date),
        reportsApi.getMonthToDate(date),
        reportsApi.getPreviousMonth(date),
      ]);
      setDaily(dailyRes.data);
      setMtd(mtdRes.data);
      setPrevMonth(prevRes.data);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to load reports right now.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedDate) {
      fetchReports(selectedDate);
    }
  }, [selectedDate, fetchReports]);

  const handleDateChange = (e) => {
    const value = e.target.value;
    if (!value) return;
    if (value > today) {
      setSelectedDate(today);
      return;
    }
    setSelectedDate(value);
  };

  return (
    <div className="app-shell">
      <Navbar />

      <main className="page-container">
        <div className="page-header">
          <div>
            <h1 className="page-title">Glucose Reports</h1>
            <p className="page-subtitle">
              Review daily, month-to-date, and previous month blood glucose summaries.
            </p>
          </div>
          <div className="report-controls">
            <label htmlFor="report-date" className="date-picker-box">
              <Calendar size={17} color="#2D8C83" />
              <input
                id="report-date"
                type="date"
                value={selectedDate}
                max={today}
                onChange={handleDateChange}
              />
            </label>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <LoadingSpinner message="Calculating reports..." />
        ) : (
          <>
            {/* A. Daily Report */}
            <section className="report-section" aria-label="Daily Report">
              <div className="report-section-header">
                <h2 className="report-section-title">Daily Report</h2>
                <span className="report-date-range">
                  {formatDisplayDate(daily?.date || selectedDate)}
                </span>
              </div>

              {daily && daily.count > 0 ? (
                <>
                  <div className="summary-grid">
                    <SummaryCard
                      label="Highest Reading"
                      value={daily.highest}
                      unit="mg/dL"
                      icon={TrendingUp}
                      tone="warning"
                    />
                    <SummaryCard
                      label="Lowest Reading"
                      value={daily.lowest}
                      unit="mg/dL"
                      icon={TrendingDown}
                    />
                    <SummaryCard
                      label="Average Reading"
                      value={daily.average?.toFixed(1)}
                      unit="mg/dL"
                      icon={Activity}
                    />
                    <SummaryCard
                      label="Total Readings"
                      value={daily.count}
                      icon={ClipboardList}
                    />
                  </div>

                  <div className="card">
                    <div className="section-header">
                      <h3 className="section-title">Readings for this day</h3>
                    </div>
                    <div className="table-wrapper">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Time Slot</th>
                            <th>Glucose Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {daily.readings.map((reading) => {
                            const status = getGlucoseStatus(
                              reading.glucose_value,
                              reading.time_slot
                            );
                            return (
                              <tr key={reading.id}>
                                <td>
                                  <span className="slot-badge">
                                    {reading.time_slot}
                                  </span>
                                </td>
                                <td>
                                  <div className="glucose-value-cell">
                                    <span className="glucose-number">
                                      {reading.glucose_value}
                                      <span className="glucose-unit-inline">
                                        mg/dL
                                      </span>
                                    </span>
                                    <span className={`glucose-pill ${status.tone}`}>
                                      {status.label}
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <ReportEmptyState />
              )}
            </section>

            {/* B. Month-to-Date Report */}
            <section className="report-section" aria-label="Month-to-Date Report">
              <div className="report-section-header">
                <h2 className="report-section-title">Month-to-Date Report</h2>
                {mtd && (
                  <span className="report-date-range">
                    {formatDisplayDate(mtd.start_date)} –{' '}
                    {formatDisplayDate(mtd.end_date)}
                  </span>
                )}
              </div>

              {mtd && mtd.count > 0 ? (
                <>
                  <div className="summary-grid">
                    <SummaryCard
                      label="Highest Reading"
                      value={mtd.highest}
                      unit="mg/dL"
                      icon={TrendingUp}
                      tone="warning"
                    />
                    <SummaryCard
                      label="Lowest Reading"
                      value={mtd.lowest}
                      unit="mg/dL"
                      icon={TrendingDown}
                    />
                    <SummaryCard
                      label="Average Reading"
                      value={mtd.average?.toFixed(1)}
                      unit="mg/dL"
                      icon={Activity}
                    />
                    <SummaryCard
                      label="Total Readings"
                      value={mtd.count}
                      icon={ClipboardList}
                    />
                  </div>
                  <MonthlyReadingsChart
                    title="Month-to-Date Glucose Readings by Time Slot"
                    readings={mtd.readings || []}
                  />
                </>
              ) : (
                <ReportEmptyState />
              )}
            </section>

            {/* C. Previous Month Report */}
            <section className="report-section" aria-label="Previous Month Report">
              <div className="report-section-header">
                <h2 className="report-section-title">
                  Previous Month Report
                  {prevMonth?.month_label ? ` (${prevMonth.month_label})` : ''}
                </h2>
                {prevMonth && (
                  <span className="report-date-range">
                    {formatDisplayDate(prevMonth.start_date)} –{' '}
                    {formatDisplayDate(prevMonth.end_date)}
                  </span>
                )}
              </div>

              {prevMonth && prevMonth.count > 0 ? (
                <>
                  <div className="summary-grid">
                    <SummaryCard
                      label="Highest Reading"
                      value={prevMonth.highest}
                      unit="mg/dL"
                      icon={TrendingUp}
                      tone="warning"
                    />
                    <SummaryCard
                      label="Lowest Reading"
                      value={prevMonth.lowest}
                      unit="mg/dL"
                      icon={TrendingDown}
                    />
                    <SummaryCard
                      label="Average Reading"
                      value={prevMonth.average?.toFixed(1)}
                      unit="mg/dL"
                      icon={Activity}
                    />
                    <SummaryCard
                      label="Total Readings"
                      value={prevMonth.count}
                      icon={ClipboardList}
                    />
                  </div>
                  <MonthlyReadingsChart
                    title={`${prevMonth.month_label} Glucose Readings by Time Slot`}
                    readings={prevMonth.readings || []}
                  />
                </>
              ) : (
                <ReportEmptyState />
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default ReportsPage;
