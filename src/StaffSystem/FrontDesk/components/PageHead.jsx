import Icon from './Icon';

export default function PageHead({ icon, title, description, right = null }) {
  return (
    <div className="page-head">
      <span className="page-icon">
        <Icon name={icon} />
      </span>
      <div className="page-head-text">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {right && <div className="page-head-actions">{right}</div>}
    </div>
  );
}
