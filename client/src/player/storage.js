// sessionStorage keeps each tab its own player (handy for testing) and survives reloads and screen locks.
export const ID_KEY = 'popquiz.playerId';
export const NAME_KEY = 'popquiz.name';

export const store = {
  get: (key) => {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      sessionStorage.setItem(key, value);
    } catch {}
  },
  remove: (key) => {
    try {
      sessionStorage.removeItem(key);
    } catch {}
  },
};
