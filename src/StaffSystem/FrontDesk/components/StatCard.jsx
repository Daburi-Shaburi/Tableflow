import Icon from './Icon';

// cardModifier / iconModifier: 'available' | 'occupied' | 'warning' | 'danger' | undefined
export default function StatCard({ icon, label, valueId, cardModifier, iconModifier }) {
  return (
    <div className={`stat-card ${cardModifier ? `stat-card--${cardModifier}` : ''}`.trim()}>
      <span className={`stat-icon ${iconModifier ? `stat-icon--${iconModifier}` : ''}`.trim()}>
        <Icon name={icon} />
      </span>
      <div>
        <p className="stat-label">{label}</p>
        <p className="stat-number" id={valueId}>
          0
        </p>
      </div>
    </div>
  );
}
