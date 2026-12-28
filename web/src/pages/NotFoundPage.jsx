import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <div className="message">
      <title>Pagină inexistentă · Cotor</title>
      <h1 className="message__title">Pagina nu există</h1>
      <p>
        Verifică adresa sau <Link to="/">vezi evenimentele</Link>.
      </p>
    </div>
  );
}
