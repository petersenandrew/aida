const pad = (value: number) => String(value).padStart(2, '0');
// Clinical grids use fixed MM/DD and 24-hour times so columns line up
export const formatDay = (value: string) => { const date = new Date(value); return `${pad(date.getMonth() + 1)}/${pad(date.getDate())}/${date.getFullYear()}`; };
export const formatMonthDay = (value: string) => { const date = new Date(value); return `${pad(date.getMonth() + 1)}/${pad(date.getDate())}`; };
export const formatTime = (value: string) => { const date = new Date(value); return `${pad(date.getHours())}:${pad(date.getMinutes())}`; };
export const formatShort = (value: string) => `${formatMonthDay(value)} ${formatTime(value)}`;
export const formatDateTime = (value: string) => `${formatDay(value)} ${formatTime(value)}`;
