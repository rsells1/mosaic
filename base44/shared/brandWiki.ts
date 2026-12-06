import { fetchPage } from './brandScan.ts';

// A brand's logo and colour from Wikidata, the free, open database behind
// Wikipedia. Well-known brands have an entry listing their official website
// (P856), their logo file on Wikimedia Commons (P154) and sometimes their
// colour (P465). The entry is matched by its website, so a namesake brand is
// never taken for this one. Used when a scan finds no real logo.

const API = 'https://www.wikidata.org/w/api.php';
const FILE_PATH = 'https://commons.wikimedia.org/wiki/Special:FilePath/';

const bareHost = (value) => {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, '');
  } catch (error) {
    return '';
  }
};

async function api(params) {
  const query = new URLSearchParams({ format: 'json', ...params });
  const page = await fetchPage(`${API}?${query}`, { accept: 'application/json', limit: 2000000 });
  if (!page.ok) return null;
  try {
    return JSON.parse(page.text);
  } catch (error) {
    return null;
  }
}

const values = (entity, property) =>
  (entity?.claims?.[property] || [])
    .filter((claim) => claim?.rank !== 'deprecated')
    .map((claim) => claim?.mainsnak?.datavalue?.value)
    .filter((value) => typeof value === 'string' && value);

// Entries whose official website is this host, found by the website itself.
async function byWebsite(host) {
  const forms = [`https://www.${host}/`, `https://www.${host}`, `https://${host}/`, `https://${host}`, `http://www.${host}/`, `http://www.${host}`];
  const found = await api({
    action: 'query',
    list: 'search',
    srsearch: `haswbstatement:${forms.map((form) => `P856=${form}`).join('|')}`,
    srlimit: '5',
  });
  return (found?.query?.search || []).map((hit) => hit?.title).filter((id) => /^Q\d+$/.test(String(id)));
}

// Entries named like the brand, checked against its website afterwards.
async function byName(name) {
  if (!name) return [];
  const found = await api({ action: 'wbsearchentities', search: name, language: 'en', type: 'item', limit: '7' });
  return (found?.search || []).map((hit) => hit?.id).filter((id) => /^Q\d+$/.test(String(id)));
}

export async function wikiBrand(host, name = '') {
  const bare = String(host || '').toLowerCase().replace(/^www\./, '');
  if (!bare) return null;
  const ids = [...new Set([...(await byWebsite(bare).catch(() => [])), ...(await byName(name).catch(() => []))])].slice(0, 10);
  if (!ids.length) return null;

  const data = await api({ action: 'wbgetentities', ids: ids.join('|'), props: 'claims' });
  const entity = ids
    .map((id) => data?.entities?.[id])
    .find((item) => values(item, 'P856').some((site) => bareHost(site) === bare));
  if (!entity) return null;

  const logo = values(entity, 'P154')[0] || '';
  const format = logo.match(/\.(svg|png|jpe?g|gif|webp)$/i)?.[1]?.toLowerCase().replace('jpeg', 'jpg') || '';
  const colours = values(entity, 'P465')
    .map((hex) => `#${hex.replace(/^#/, '').toLowerCase()}`)
    .filter((hex) => /^#[0-9a-f]{6}$/.test(hex));

  return {
    id: entity.id,
    logo: logo
      ? { url: `${FILE_PATH}${encodeURIComponent(logo.replace(/ /g, '_'))}`, kind: 'primary', on_dark: false, format, text: 'Wikidata logo', origin: 'wikidata' }
      : null,
    colours,
  };
}
