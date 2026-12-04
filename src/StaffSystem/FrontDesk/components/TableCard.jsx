import { formatRemaining } from '../hooks/useTables';

// state: 'available' | 'occupied' | 'warning' | 'expired' | 'billing'
export default function TableCard({
  table,
  onClick,
  selected = false,
  disabled = false,
  showTimer = false,
  children,
}) {
  const className = `table-card table-card--${table.state}${selected ? ' is-selected' : ''}`;

  const content = (
    <>
      <span className="table-card__name">Table {table.table_number}</span>
      {table.state !== 'available' && table.customer_name && (
        <span className="table-card__customer" title={table.customer_name}>
          {table.customer_name}
        </span>
      )}
      <span className="table-card__meta">{table.capacity} seats</span>
      {showTimer && table.remainingMs !== null && (
        <span className="table-card__timer">{formatRemaining(table.remainingMs)}</span>
      )}
      {children}
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick} disabled={disabled}>
        {content}
      </button>
    );
  }

  return <div className={className}>{content}</div>;
}