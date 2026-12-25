export function Bar({ value }) {
  return (
    <div className="bar">
      <span style={{ scale: value / 100 + " 1" }} />
    </div>
  );
}
