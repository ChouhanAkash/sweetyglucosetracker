function SummaryCard({ label, value, unit, icon: Icon, tone = 'primary', hint }) {
  const displayValue =
    value === null || value === undefined || value === '' ? '—' : value;

  return (
    <div className="summary-card">
      <div className="summary-card-top">
        <span className="summary-label">{label}</span>
        {Icon && (
          <span className={`summary-icon${tone !== 'primary' ? ` ${tone}` : ''}`}>
            <Icon size={18} />
          </span>
        )}
      </div>
      <div className="summary-value-row">
        <span className="summary-value">{displayValue}</span>
        {unit && displayValue !== '—' && <span className="summary-unit">{unit}</span>}
      </div>
      {hint && <span className="summary-hint">{hint}</span>}
    </div>
  );
}

export default SummaryCard;
