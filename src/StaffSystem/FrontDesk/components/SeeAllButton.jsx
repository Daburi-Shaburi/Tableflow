import Icon from './Icon';

export default function SeeAllButton({ onClick }) {
  return (
    <button
      type="button"
      className="button button--outline button--small"
      onClick={onClick}
    >
      See all
      <Icon name="arrow" />
    </button>
  );
}
