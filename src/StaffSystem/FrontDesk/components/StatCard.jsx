import Icon from './Icon';

export default function StatCard({ icon, label, valueId, value = 0, cardModifier, iconModifier }) {
  return (
    <div className={`stat-card ${cardModifier ? `stat-card--${cardModifier}` : ''}`.trim()}>
      <span className={`stat-icon ${iconModifier ? `stat-icon--${iconModifier}` : ''}`.trim()}>
        <Icon name={icon} />
      </span>
      <div>
        <p className="stat-label">{label}</p>
        <p className="stat-number" id={valueId}>
          {value}
        </p>
      </div>
    </div>
  );
}