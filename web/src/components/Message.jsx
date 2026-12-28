/** Mesaj pentru stările gol, eroare și încărcare. action = [text, funcție] */
export default function Message({ title, children, action, role }) {
  return (
    <div className="message" role={role}>
      <p className="message__title">{title}</p>
      {children && <p>{children}</p>}
      {action && (
        <button type="button" className="button button--quiet" onClick={action[1]}>
          {action[0]}
        </button>
      )}
    </div>
  );
}
