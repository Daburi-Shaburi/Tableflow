const BASE_ITEMS = [
  { dot: 'available', label: 'Available' },
  { dot: 'occupied', label: 'Occupied' },
  { dot: 'expired', label: 'Overtime' },
  { dot: 'billing', label: 'Billing out' },
];

export const TIMER_LEGEND_ITEMS = [
  { dot: 'available', label: 'Available' },
  { dot: 'occupied', label: 'Occupied' },
  { dot: 'warning', label: 'Almost out of time' },
  { dot: 'expired', label: 'Overtime' },
  { dot: 'billing', label: 'Billing out' },
];

// className examples: '' | 'legend--bar' | 'legend--center'
export default function Legend({ className = '', items = BASE_ITEMS }) {
  return (
    <div className={`legend ${className}`.trim()}>
      {items.map(({ dot, label }) => (
        <span className="legend-item" key={dot}>
          <i className={`dot dot--${dot}`} />
          {label}
        </span>
      ))}
    </div>
  );
}
