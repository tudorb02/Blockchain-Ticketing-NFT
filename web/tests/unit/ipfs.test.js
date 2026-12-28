import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanMetadata, getImageUrls, loadMetadata, parseIpfsUri } from '../../src/chain/ipfs';

const CID = 'bafkreieqsr7dr6gepndhd7wmw5m3orddrhcgwl6xefqy57tshrmqi7phy4';
const OTHER = 'bafkreifgw63ifqcczqgdmyhnq2qaaixgesbektum6humuxvvdhyr7x7ivi';

afterEach(() => vi.unstubAllGlobals());

describe('doar adresele ipfs://<CID> sunt acceptate', () => {
  test('CIDv1 și CIDv0', () => {
    expect(parseIpfsUri(`ipfs://${CID}`)).toBe(CID);
    expect(parseIpfsUri('ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG')).toMatch(/^Qm/);
  });
  test.each([
    '', undefined, 'javascript:alert(1)', 'https://exemplu.ro/a.png', `ipfs://${CID}/../../x`, `ipfs://${CID}?a=1`,
    'ipfs://scurt', `data:image/svg+xml,${CID}`,
  ])('refuză %s', (uri) => {
    expect(parseIpfsUri(uri)).toBeNull();
    expect(getImageUrls(uri)).toEqual([]);
  });
});

test('metadatele străine sunt curățate', () => {
  expect(cleanMetadata({ description: { a: 1 }, location: 'x'.repeat(5000), image: 'https://exemplu.ro/a.png' })).toEqual({
    description: '',
    location: 'x'.repeat(2000),
    image: null,
  });
  expect(cleanMetadata(null)).toEqual({ description: '', location: '', image: null });
});

test('dacă prima sursă întoarce pagina aplicației (HTML), încearcă următoarea', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response('<!doctype html>'))
    .mockResolvedValueOnce(new Response(JSON.stringify({ description: 'Bună' })));
  vi.stubGlobal('fetch', fetchMock);
  expect((await loadMetadata(`ipfs://${CID}`)).description).toBe('Bună');
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`/ipfs/${CID}`, `/ipfs-gateway/${CID}`]);
});

test('dacă nicio sursă nu răspunde, întoarce null și reîncearcă data viitoare', async () => {
  const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  vi.stubGlobal('fetch', fetchMock);
  expect(await loadMetadata(`ipfs://${OTHER}`)).toBeNull();
  const calls = fetchMock.mock.calls.length;
  expect(await loadMetadata(`ipfs://${OTHER}`)).toBeNull();
  expect(fetchMock.mock.calls.length).toBe(2 * calls);
});
