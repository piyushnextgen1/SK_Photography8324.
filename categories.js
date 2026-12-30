export const CATEGORIES = ['Wedding','Pre-Wedding','Event','Nature','Wildlife','Portrait','Cinematic','Birthday and Celebration','Family','Other'].map(c => c + ' Photography');
export const bySort = (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);
