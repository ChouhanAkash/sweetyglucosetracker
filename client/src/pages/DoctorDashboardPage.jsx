import { useEffect, useState, useCallback } from 'react';
import {
  Users,
  Calendar,
  Activity,
  TrendingUp,
  TrendingDown,
  ClipboardList,
  AlertCircle,
  Stethoscope,
  Eye,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { doctorApi } from '../services/api';
import {
  getTodayString,
  formatDisplayDate,
  getGlucoseStatus,
  getInitials,
} from '../utils/dateUtils';
import Navbar from '../components/Navbar';
import SummaryCard from '../components/SummaryCard';
import MonthlyReadingsChart from '../components/MonthlyReadingsChart';
import Pagination from '../components/Pagination';
import LoadingSpinner from '../components/LoadingSpinner';

const PAGE_SIZE = 10;

function DoctorDashboardPage() {
  const { user } = useAuth();
  const today = getTodayString();

  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [selectedDate, setSelectedDate] = useState(today);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [error, setError] = useState('');

  const [readings, setReadings] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    totalRecords: 0,
    totalPages: 0,
  });
  const [currentPage, setCurrentPage] = useState(1);

  const [daily, setDaily] = useState(null);
  const [mtd, setMtd] = useState(null);
  const [prevMonth, setPrevMonth] = useState(null);

  const loadPatients = useCallback(async () => {
    setLoadingPatients(true);
    setError('');
    try {
      const res = await doctorApi.getPatients();
      const list = res.data.patients || [];
      setPatients(list);
      if (list.length > 0) {
        setSelectedPatient(list[0]);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to load assigned patients.'
      );
    } finally {
      setLoadingPatients(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const loadPatientData = useCallback(async (patientId, date, page) => {
    if (!patientId) return;
    setLoadingDetails(true);
    setError('');
    try {
      const [readingsRes, dailyRes, mtdRes, prevRes] = await Promise.all([
        doctorApi.getPatientReadings(patientId, { page, limit: PAGE_SIZE }),
        doctorApi.getPatientDailyReport(patientId, date),
        doctorApi.getPatientMonthToDateReport(patientId, date),
        doctorApi.getPatientPreviousMonthReport(patientId, date),
      ]);
      setReadings(readingsRes.data.readings || []);
      setPagination(readingsRes.data.pagination);
      setDaily(dailyRes.data);
      setMtd(mtdRes.data);
      setPrevMonth(prevRes.data);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to load patient records.'
      );
    } finally {
      setLoadingDetails(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPatient) {
      loadPatientData(selectedPatient.id, selectedDate, currentPage);
    }
  }, [selectedPatient, selectedDate, currentPage, loadPatientData]);

  const handleSelectPatient = (patient) => {
    setSelectedPatient(patient);
    setCurrentPage(1);
  };

  return (
    <div className="app-shell">
      <Navbar />

      <main className="page-container">
        <div className="page-header">
          <div>
            <h1 className="page-title">Doctor Portal</h1>
            <p className="page-subtitle">
              Welcome, {user?.name}. View read-only glucose readings and reports for your assigned patients.
            </p>
          </div>
          {selectedPatient && (
            <div className="report-controls">
              <label htmlFor="doctor-report-date" className="date-picker-box">
                <Calendar size={17} color="#2D8C83" />
                <input
                  id="doctor-report-date"
                  type="date"
                  value={selectedDate}
                  max={today}
                  onChange={(e) => {
                    if (e.target.value && e.target.value <= today) {
                      setSelectedDate(e.target.value);
                    }
                  }}
                />
              </label>
            </div>
          )}
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {loadingPatients ? (
          <LoadingSpinner message="Loading your assigned patients..." />
        ) : patients.length === 0 ? (
          <div className="card">
            <div className="empty-state">
              <div className="empty-icon">
                <Stethoscope size={26} />
              </div>
              <h2 className="empty-title">No assigned patients yet</h2>
              <p className="empty-text">
                Once patients are assigned to your account, their glucose logs and
                monthly reports will appear here in read-only mode.
              </p>
            </div>
          </div>
        ) : (
          <div className="doctor-layout">
            <aside className="card doctor-sidebar" aria-label="Assigned patients">
              <div className="section-header">
                <div>
                  <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Users size={18} color="#2D8C83" />
                    Assigned Patients ({patients.length})
                  </h2>
                </div>
              </div>
              <div className="patient-list">
                {patients.map((patient) => {
                  const isActive = selectedPatient?.id === patient.id;
                  return (
                    <button
                      key={patient.id}
                      type="button"
                      className={`patient-item${isActive ? ' active' : ''}`}
                      onClick={() => handleSelectPatient(patient)}
                    >
                      <span className="user-avatar">{getInitials(patient.name)}</span>
                      <span className="patient-item-meta">
                        <span className="patient-item-name">{patient.name}</span>
                        <span className="patient-item-sub">
                          {patient.total_readings} readings
                          {patient.last_reading_date
                            ? ` • Last: ${formatDisplayDate(patient.last_reading_date)}`
                            : ''}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>

            <section className="doctor-main">
              {selectedPatient && (
                <>
                  <div className="alert alert-info" style={{ marginBottom: 20 }}>
                    <Eye size={18} />
                    <span>
                      Viewing <strong>{selectedPatient.name}</strong> ({selectedPatient.email}) — read-only clinical view.
                    </span>
                  </div>

                  {loadingDetails ? (
                    <LoadingSpinner message="Loading patient reports..." />
                  ) : (
                    <>
                      <div className="report-section">
                        <div className="report-section-header">
                          <h2 className="report-section-title">Daily Summary</h2>
                          <span className="report-date-range">
                            {formatDisplayDate(daily?.date || selectedDate)}
                          </span>
                        </div>
                        <div className="summary-grid">
                          <SummaryCard
                            label="Highest Reading"
                            value={daily?.highest}
                            unit="mg/dL"
                            icon={TrendingUp}
                            tone="warning"
                          />
                          <SummaryCard
                            label="Lowest Reading"
                            value={daily?.lowest}
                            unit="mg/dL"
                            icon={TrendingDown}
                          />
                          <SummaryCard
                            label="Average Reading"
                            value={daily?.average?.toFixed?.(1) ?? null}
                            unit="mg/dL"
                            icon={Activity}
                          />
                          <SummaryCard
                            label="Total Readings"
                            value={daily?.count ?? 0}
                            icon={ClipboardList}
                          />
                        </div>
                      </div>

                      <div className="report-section">
                        <div className="report-section-header">
                          <h2 className="report-section-title">Month-to-Date Trend</h2>
                          {mtd && (
                            <span className="report-date-range">
                              {formatDisplayDate(mtd.start_date)} – {formatDisplayDate(mtd.end_date)}
                            </span>
                          )}
                        </div>
                        <MonthlyReadingsChart
                          title="Glucose Readings by Time Slot"
                          readings={mtd?.readings || []}
                          emptyMessage="No readings available for this patient in the selected period."
                        />
                      </div>

                      {prevMonth && prevMonth.count > 0 && (
                        <div className="report-section">
                          <div className="report-section-header">
                            <h2 className="report-section-title">
                              Previous Month ({prevMonth.month_label})
                            </h2>
                            <span className="report-date-range">
                              Avg: {prevMonth.average?.toFixed(1)} mg/dL • {prevMonth.count} readings
                            </span>
                          </div>
                          <MonthlyReadingsChart
                            title={`${prevMonth.month_label} Readings by Time Slot`}
                            readings={prevMonth.readings || []}
                          />
                        </div>
                      )}

                      <div className="card">
                        <div className="section-header">
                          <div>
                            <h2 className="section-title">Patient Reading History</h2>
                            <p className="section-subtitle">
                              Read-only log ({pagination.totalRecords} total readings)
                            </p>
                          </div>
                        </div>

                        {readings.length === 0 ? (
                          <div className="empty-state">
                            <p className="empty-text">
                              No readings have been logged by this patient yet.
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className="table-wrapper">
                              <table className="data-table">
                                <thead>
                                  <tr>
                                    <th>Date</th>
                                    <th>Time Slot</th>
                                    <th>Glucose Value</th>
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
                            <Pagination
                              pagination={pagination}
                              loading={loadingDetails}
                              onPageChange={(page) => setCurrentPage(page)}
                            />
                          </>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export default DoctorDashboardPage;
