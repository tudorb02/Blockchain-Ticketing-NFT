import { useState } from 'react';
import { getAddress, isAddress } from 'ethers';
import { platform } from '../chain/contracts';
import { describeError } from '../chain/errors';
import { shortAddress } from '../format';
import Field from './Field';
import { useTransaction } from './TransactionDialog';

/** Doar administratorul (owner) vede acest formular. */
export default function ApproveOrganizer() {
  const openTransaction = useTransaction();
  const [error, setError] = useState(null);

  async function handleSubmit(submit) {
    submit.preventDefault();
    const input = submit.target.elements.organizer;
    const text = input.value.trim();
    if (!isAddress(text)) {
      setError('Lipește adresa completă a contului: 0x urmat de 40 de caractere.');
      input.focus();
      return;
    }
    setError(null);
    const address = getAddress(text);
    let isApproved;
    try {
      isApproved = await platform.isApprovedOrganizer(address);
    } catch (failure) {
      setError(describeError(failure));
      return;
    }
    openTransaction({
      title: isApproved ? 'Retragi aprobarea' : 'Aprobi un organizator',
      note: isApproved
        ? 'Contul e aprobat acum. Fără aprobare nu mai poate crea evenimente noi; cele publicate rămân.'
        : 'Contul va putea publica evenimente și va primi banii din bilete.',
      done: isApproved ? 'Contul nu mai este organizator.' : 'Contul poate publica evenimente.',
      steps: [
        {
          label: `${isApproved ? 'Retragi aprobarea pentru' : 'Aprobi'} ${shortAddress(address)}`,
          method: 'setOrganizerApproval',
          args: [address, !isApproved],
        },
      ],
      onDone: () => {
        input.value = '';
      },
    });
  }

  return (
    <form className="approve" onSubmit={handleSubmit} noValidate>
      <Field
        name="organizer"
        label="Adresa contului"
        hint="Dacă e deja aprobat, îi poți retrage aprobarea."
        error={error}
        autoComplete="off"
        spellCheck="false"
      />
      <button type="submit" className="button">
        Verifică contul
      </button>
    </form>
  );
}
