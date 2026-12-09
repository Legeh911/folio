// Shared class strings from the original design system, so pages stay consistent.
export const card = "bg-light-surface-container-lowest rounded-md shadow-sm";
export const chip =
  "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container-low text-light-secondary font-label text-label-sm";
export const primaryBtn =
  "inline-flex items-center justify-center gap-2 px-5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60 transition-colors";
export const secondaryBtn =
  "inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-surface-container-low text-light-on-surface font-label text-label-md hover:bg-light-surface-container disabled:opacity-60 transition-colors";
export const dangerBtn =
  "inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-error-container text-light-on-error-container font-label text-label-md hover:opacity-90 disabled:opacity-60";
export const input =
  "w-full rounded bg-light-surface-container-low border-none px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary";
export const label = "font-label text-label-sm text-light-on-surface";
export const h1 = "font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance";
export const h2 = "font-headline text-headline-md text-light-on-surface";
export const muted = "font-body text-body-sm text-light-on-surface-variant";
export const pageMain = "flex-1 w-full max-w-5xl mx-auto px-4 md:px-8 py-6 md:py-8 flex flex-col gap-8";
export const tabCls = (active: boolean) =>
  `px-4 py-3 border-b-2 font-label text-label-lg whitespace-nowrap ${
    active ? "border-light-primary text-light-primary" : "border-transparent text-light-on-surface-variant hover:text-light-on-surface"
  }`;
export const pillCls = (active: boolean) =>
  `px-3.5 py-1.5 rounded-full font-label text-label-md ${
    active ? "bg-light-primary text-light-on-primary" : "bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface"
  }`;
