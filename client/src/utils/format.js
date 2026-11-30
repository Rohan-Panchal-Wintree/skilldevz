export const brand = { name: 'SkillDevz', tagline: 'Learn by Doing. Build Skills That Matter.' };
export const money = (amount, currency) => new Intl.NumberFormat('en', {
  style: 'currency', currency, currencyDisplay: currency === 'AED' ? 'code' : 'symbol',
  maximumFractionDigits: 2, minimumFractionDigits: amount % 100 ? 2 : 0,
}).format(amount / 100);
export const date = value => new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value));
export const time = value => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
export const fullTitle = course => [course.title, course.subtitle].filter(Boolean).join(' — ');
export const statuses = { 'in-progress': 'In progress', completed: 'Completed', locked: 'Locked', available: 'Available', open: 'Open', resolved: 'Resolved' };
export const coursePath = course => '/courses/' + course.slug;
export const learnPath = (course, item) => '/learn/' + course.slug + (item?.slug ? '/' + item.slug : '');
export const redirectPath = (value, fallback = '/dashboard') => (
  typeof value === 'string' && /^\/(?![/\\])/.test(value) && !value.includes('\\') ? value : fallback
);
