import ConnectButton from './ConnectButton';

export default function ConnectPrompt({ children }) {
  return (
    <div className="message">
      <p className="message__title">Conectează-ți contul</p>
      <p>{children}</p>
      <ConnectButton />
    </div>
  );
}
