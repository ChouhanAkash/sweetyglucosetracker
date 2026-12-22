import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import {
  TIME_SLOTS,
  formatDisplayDate,
  formatShortDate,
} from '../utils/dateUtils';

// Harmonious healthcare palette anchored around Sweety's primary teal
const SLOT_COLORS = {
  'Morning (fasting)': '#2D8C83',
  'After breakfast': '#F2B66D',
  'After lunch': '#4A90A4',
  'After dinner': '#E57373',
};

/**
 * Transforms a flat readings array into one row per date with separate fields
 * for each time slot so multiple readings on the same date render as distinct points.
 */
function buildChartSeries(readings) {
  const byDate = new Map();

  for (const reading of readings) {
    const existing = byDate.get(reading.reading_date) || {
      date: reading.reading_date,
      label: formatShortDate(reading.reading_date),
    };
    existing[reading.time_slot] = reading.glucose_value;
    byDate.set(reading.reading_date, existing);
  }

  return Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;

  const dateStr = payload[0]?.payload?.date;
  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-date">{formatDisplayDate(dateStr)}</p>
      <div className="chart-tooltip-rows">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="chart-tooltip-row">
            <span
              className="chart-tooltip-dot"
              style={{ backgroundColor: entry.color }}
            />
            <span className="chart-tooltip-slot">{entry.name}:</span>
            <strong className="chart-tooltip-value">{entry.value} mg/dL</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function MonthlyReadingsChart({
  title,
  readings = [],
  emptyMessage = 'No readings available for this period. Start by adding your first reading.',
}) {
  if (!readings || readings.length === 0) {
    return (
      <div className="card chart-card">
        {title && <h3 className="chart-title">{title}</h3>}
        <div className="empty-state" style={{ padding: '28px 16px' }}>
          <div className="empty-icon">
            <BarChart3 size={22} />
          </div>
          <p className="empty-text">{emptyMessage}</p>
        </div>
      </div>
    );
  }

  const chartData = buildChartSeries(readings);
  const activeSlots = TIME_SLOTS.filter((slot) =>
    readings.some((r) => r.time_slot === slot)
  );

  return (
    <div className="card chart-card" data-testid="monthly-glucose-chart">
      <h3 className="chart-title">{title}</h3>
      <div className="chart-container chart-container-lg">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 18, left: -8, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E3EBE8" />
            <XAxis
              dataKey="label"
              tick={{ fill: '#7B8794', fontSize: 12 }}
              axisLine={{ stroke: '#CDDAD5' }}
              tickLine={false}
            />
            <YAxis
              domain={['dataMin - 10', 'dataMax + 10']}
              tick={{ fill: '#7B8794', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              label={{
                value: 'mg/dL',
                angle: -90,
                position: 'insideLeft',
                fill: '#7B8794',
                fontSize: 11,
                offset: 16,
              }}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend
              wrapperStyle={{ fontSize: '0.82rem', paddingTop: '8px' }}
              iconType="circle"
            />
            {activeSlots.map((slot) => (
              <Line
                key={slot}
                type="monotone"
                dataKey={slot}
                name={slot}
                stroke={SLOT_COLORS[slot]}
                strokeWidth={2}
                connectNulls
                dot={{ r: 4, fill: SLOT_COLORS[slot], strokeWidth: 0 }}
                activeDot={{ r: 6, fill: SLOT_COLORS[slot] }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default MonthlyReadingsChart;
