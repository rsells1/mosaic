const NAME_KEY = 'mosaic.name';
export const DEFAULT_NAME = 'Your studio';

export function getDisplayName() {
  try {
    return localStorage.getItem(NAME_KEY) || DEFAULT_NAME;
  } catch (e) {
    return DEFAULT_NAME;
  }
}

export function setDisplayName(value) {
  try {
    localStorage.setItem(NAME_KEY, value);
  } catch (e) {
    /* storage unavailable */
  }
}

export function initialsFor(name) {
  return (name || 'Y').trim().slice(0, 1).toUpperCase();
}