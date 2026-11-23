import Icon from './Icon';

// `headerRight` is whatever sits on the right of the panel header (button, pill, ...).
export default function Panel({ icon, title, headerRight, children }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">
          <Icon name={icon} />
          {title}
        </h2>
        {headerRight}
      </div>
      {children}
    </section>
  );
}
