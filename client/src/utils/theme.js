const THEME_KEY = 'appearanceTheme';

export const resolveTheme = (theme) => {
  return 'dark';
};

export const applyTheme = (theme) => {
  const resolved = 'dark';
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.style.colorScheme = resolved;
};

export const getStoredTheme = () => {
  return 'dark';
};

export const persistTheme = (theme) => {
  localStorage.setItem(THEME_KEY, 'dark');
};

export const initTheme = () => {
  applyTheme('dark');
  persistTheme('dark');
  return 'dark';
};
