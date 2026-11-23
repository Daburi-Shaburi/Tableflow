// Renders an icon from the sprite defined in IconSprite.
// `useId` is only needed when the <use> element must keep an id (e.g. confirm modal).
export default function Icon({ name, useId }) {
  return (
    <svg className="icon">
      <use id={useId} href={`#icon-${name}`} />
    </svg>
  );
}
