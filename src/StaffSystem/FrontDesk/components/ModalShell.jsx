import Icon from '../components/Icon';

// Shared frame: title bar with icon + close button, then the body.
export default function ModalShell({
  id,
  hidden,
  wide = false,
  barId,
  barClassName = '',
  icon,
  iconUseId,
  title,
  onClose,
  children,
}) {
  return (
    <section
      className={`modal ${wide ? 'modal--wide' : ''}`.trim()}
      id={id}
      hidden={hidden}
    >
      <div className={`modal-bar ${barClassName}`.trim()} id={barId}>
        <Icon name={icon} useId={iconUseId} />
        <span>{title}</span>
        <button
          type="button"
          className="modal-x"
          aria-label="Close"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </section>
  );
}
