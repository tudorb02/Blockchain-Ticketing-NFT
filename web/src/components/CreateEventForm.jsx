import { useState } from 'react';
import { parseIpfsUri, uploadMetadata } from '../chain/ipfs';
import { checkPoster, readEventForm } from '../eventForm';
import { formatDate, formatEth, formatNumber, formatTime } from '../format';
import { useChain } from '../state/ChainProvider';
import Field from './Field';
import { useTransaction } from './TransactionDialog';

const formatMoment = (seconds) => `${formatDate(seconds)}, ora ${formatTime(seconds)}`;

export default function CreateEventForm() {
  const { now } = useChain();
  const openTransaction = useTransaction();
  const [details, setDetails] = useState('none'); // none | upload | link
  const [errors, setErrors] = useState({});
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);

  async function handleSubmit(submit) {
    submit.preventDefault();
    const form = submit.target;
    const values = Object.fromEntries(new FormData(form));
    const { params, errors: found } = readEventForm(values, now);
    if (details === 'link' && !parseIpfsUri(values.metadataURI.trim())) {
      found.metadataURI = 'Lipește o adresă de forma ipfs://bafk…';
    }
    if (details === 'upload') {
      const posterError = checkPoster(values.poster);
      if (posterError) found.poster = posterError;
    }
    setErrors(found);
    setUploadError(null);
    const [firstInvalid] = [...form.elements].filter((element) => found[element.name]);
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    if (details === 'link') params.metadataURI = values.metadataURI.trim();
    if (details === 'upload') {
      setIsUploading(true);
      try {
        params.metadataURI = await uploadMetadata({ ...values, name: params.name });
      } catch (failure) {
        setUploadError(failure.message);
        return;
      } finally {
        setIsUploading(false);
      }
    }
    openTransaction({
      title: `Publici ${params.name}`,
      note: `Începe ${formatMoment(params.startsAt)} și se termină ${formatMoment(params.endsAt)}. Datele, prețul și regulile nu mai pot fi schimbate după publicare.`,
      done: 'Evenimentul e în program și biletele se vând.',
      steps: [
        { label: `${formatNumber(params.capacity)} × ${formatEth(params.price)}`, method: 'createEvent', args: [params] },
      ],
      onDone: () => {
        form.reset();
        setDetails('none');
      },
    });
  }

  return (
    <form className="event-form" onSubmit={handleSubmit} noValidate>
      <Field name="name" label="Nume" error={errors.name} maxLength="100" autoComplete="off" />
      <div className="event-form__pair">
        <Field name="startsAt" label="Începe" type="datetime-local" error={errors.startsAt} />
        <Field name="endsAt" label="Se termină" type="datetime-local" error={errors.endsAt} />
      </div>
      <div className="event-form__pair">
        <Field name="price" label="Preț în ETH" inputMode="decimal" error={errors.price} autoComplete="off" />
        <Field name="capacity" label="Număr de bilete" inputMode="numeric" error={errors.capacity} autoComplete="off" />
      </div>
      <div className="event-form__pair">
        <Field
          name="maxPerWallet"
          label="Bilete pentru un cont"
          hint="Limita la vânzarea inițială"
          inputMode="numeric"
          defaultValue="2"
          error={errors.maxPerWallet}
          autoComplete="off"
        />
        <Field
          name="maxResalePercent"
          label="Preț maxim la revânzare, în %"
          hint="Din prețul inițial, între 100 și 125"
          inputMode="numeric"
          defaultValue="125"
          error={errors.maxResalePercent}
          autoComplete="off"
        />
      </div>

      <fieldset className="field">
        <legend>Afiș și descriere (pe IPFS)</legend>
        <DetailsOption value="none" current={details} onChange={setDetails} label="Fără detalii" />
        <DetailsOption value="upload" current={details} onChange={setDetails} label="Le încarc prin nodul meu IPFS" />
        <DetailsOption value="link" current={details} onChange={setDetails} label="Am deja o adresă ipfs://" />
      </fieldset>

      {details === 'upload' && (
        <>
          <Field
            name="poster"
            label="Afiș"
            hint="PNG, JPEG sau WebP, cel mult 2 MB, ideal vertical (3:4)"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            error={errors.poster}
          />
          <Field name="location" label="Loc" maxLength="200" autoComplete="off" />
          <Field name="description" label="Descriere" as="textarea" rows="4" maxLength="2000" />
        </>
      )}
      {details === 'link' && (
        <Field
          name="metadataURI"
          label="Adresa metadatelor"
          hint="Un JSON cu name, description, image și location"
          error={errors.metadataURI}
          autoComplete="off"
        />
      )}

      <div role="status">
        {isUploading && <p className="status status--sent">Se încarcă pe IPFS…</p>}
        {uploadError && <p className="status status--failed">{uploadError}</p>}
      </div>
      <button type="submit" className="button" disabled={isUploading}>
        Publică evenimentul
      </button>
    </form>
  );
}

function DetailsOption({ value, current, onChange, label }) {
  return (
    <label className="option">
      <input type="radio" name="details" value={value} checked={current === value} onChange={() => onChange(value)} />
      {label}
    </label>
  );
}
