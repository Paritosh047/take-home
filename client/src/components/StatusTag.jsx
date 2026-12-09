// Status is never color alone: each tag carries an icon and a label.
const LOOK = {
  attention: { icon: '!', label: 'Needs a look' },
  watch: { icon: '~', label: 'Keep an eye on' },
  ok: { icon: '✓', label: 'Looks fine' },
  unknown: { icon: '?', label: 'Not enough data' },
};

export default function StatusTag({ status }) {
  const { icon, label } = LOOK[status] || LOOK.unknown;
  return (
    <span className={`tag tag-${status}`}>
      <span className="tag-icon" aria-hidden="true">
        {icon}
      </span>
      {label}
    </span>
  );
}
