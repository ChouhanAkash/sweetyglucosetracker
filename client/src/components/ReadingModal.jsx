import { useEffect, useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { TIME_SLOTS, getTodayString } from '../utils/dateUtils';
import { validateReadingForm } from '../utils/validation';

function ReadingModal({
  isOpen,
  mode = 'add',
  initialReading = null,
  existingReadings = [],
  onClose,
  onSave,
}) {
  const [form, setForm] = useState({
    reading_date: getTodayString(),
    time_slot: TIME_SLOTS[0],
    glucose_value: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (mode === 'edit' && initialReading) {
      setForm({
        reading_date: initialReading.reading_date,
        time_slot: initialReading.time_slot,
        glucose_value: String(initialReading.glucose_value),
      });
    } else {
      const today = getTodayString();
      const takenToday = existingReadings
        .filter((r) => r.reading_date === today)
        .map((r) => r.time_slot);
      const nextAvailableSlot =
        TIME_SLOTS.find((slot) => !takenToday.includes(slot)) || TIME_SLOTS[0];

      setForm({
        reading_date: today,
        time_slot: nextAvailableSlot,
        glucose_value: '',
      });
    }
    setErrors({});
    setServerError('');
  }, [isOpen, mode, initialReading, existingReadings]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationErrors = validateReadingForm(
      form,
      existingReadings,
      mode === 'edit' ? initialReading?.id : null
    );

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    setServerError('');

    try {
      await onSave({
        reading_date: form.reading_date,
        time_slot: form.time_slot,
        glucose_value: Number(String(form.glucose_value).trim()),
      });
    } catch (err) {
      const data = err.response?.data;
      if (data?.errors) {
        setErrors(data.errors);
      } else {
        setServerError(
          data?.message || 'Unable to save reading. Please try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reading-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 className="modal-title" id="reading-modal-title">
            {mode === 'edit' ? 'Edit Reading' : 'Add Glucose Reading'}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            {serverError && (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={18} />
                <span>{serverError}</span>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="reading_date" className="form-label">
                Date
              </label>
              <input
                id="reading_date"
                name="reading_date"
                type="date"
                max={getTodayString()}
                className={`form-input${errors.reading_date ? ' has-error' : ''}`}
                value={form.reading_date}
                onChange={handleChange}
              />
              {errors.reading_date && (
                <span className="form-error">{errors.reading_date}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="time_slot" className="form-label">
                Time Slot
              </label>
              <select
                id="time_slot"
                name="time_slot"
                className={`form-select${errors.time_slot ? ' has-error' : ''}`}
                value={form.time_slot}
                onChange={handleChange}
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
              {errors.time_slot && (
                <span className="form-error">{errors.time_slot}</span>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="glucose_value" className="form-label">
                Glucose Value (mg/dL)
              </label>
              <input
                id="glucose_value"
                name="glucose_value"
                type="number"
                inputMode="numeric"
                min="40"
                max="600"
                step="1"
                placeholder="e.g., 110"
                className={`form-input${errors.glucose_value ? ' has-error' : ''}`}
                value={form.glucose_value}
                onChange={handleChange}
              />
              {errors.glucose_value ? (
                <span className="form-error">{errors.glucose_value}</span>
              ) : (
                <span className="form-hint">
                  Enter a whole number between 40 and 600 mg/dL.
                </span>
              )}
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting && <span className="spinner spinner-sm" aria-hidden="true" />}
              Save Reading
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ReadingModal;
