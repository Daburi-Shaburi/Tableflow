import Icon from './Icon';

export default function PageHead({ icon, title, description }) {
  return (
    <div className="page-head">
      <span className="page-icon">
        <Icon name={icon} />
      </span>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </div>
  );
}
