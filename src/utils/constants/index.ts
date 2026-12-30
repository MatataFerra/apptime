/* 
  @summary Contants for Routes
  @description This constants are used to handle routes
*/
export const QUERY_PARAMS = {
  USER_ID: "userId",
  PROFILE: "profile",
  SHIFTS: "shifts",
  CONFIG: "config",
  EMAIL: "email",
  ONLY: "only",
};

export const now = new Date(Date.now());

/** Google sign-in isn't set up yet: nothing offers it until this is true. */
export const GOOGLE_SIGN_IN: boolean = false;

export const SALT = 10;

export const USER_ROLES = {
  ADMIN: "ADMIN",
  USER: "USER",
  SUPER_USER: "SUPER_USER",
};

export const SUPPORTED_LOCALES = ["en", "es"] as const;
export const DEFAULT_LOCALE = SUPPORTED_LOCALES[0];
/** Each language in its own words, for language pickers. */
export const LANGUAGE_NAMES: Record<(typeof SUPPORTED_LOCALES)[number], string> = {
  en: "English",
  es: "Español",
};

export const PASSWORD = {
  PASSWORD_CODE_ERRORS: {
    CAPITAL_LETTER: 1,
    ONE_NUMBER: 2,
    MIN_LENGTH: 3,
    SPECIAL_CHAR: 4,
  },

  PASSWORD_MESSAGE_ERROR: {
    CAPITAL_LETTER: "Password must have at least one capital letter",
    ONE_NUMBER: "Password must have at least one number",
    MIN_LENGTH: "Password must have at least minimun length",
    SPECIAL_CHAR: "Password must have at least one special character",
  },

  PASSWORD_REQUIREMENTS: {
    CAPITAL_LETTER: "At least 1 uppercase letter",
    ONE_NUMBER: "At least 1 number",
    MIN_LENGTH: "At least 8 characters",
    SPECIAL_CHAR: "At least 1 special character",
  },
};

export const MAX_ATTEMPTS_TO_REGISTER = 3;
export const MAX_TIME_FOR_RETRY_REGISTER_IN_MS = 60000;

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export const CHART_MONTH = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"],
  es: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sept", "Oct", "Nov", "Dic"],
} as const;

export const FULL_MONTHS_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const WEEK_DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thrusday",
  "friday",
  "saturday",
  "sunday",
] as const;

export const TAX_CODES = {
  M: 0,
  CAE: 1,
  NONE: 2,
} as const;

export const TYPE_SHIFT = {
  PRODUCTION: "Production",
  TRACK: "Hourly",
  FAST: "Hourly",
} as const;

/** Pay multiplier for a worked public holiday when the shift or Settings says nothing else. */
export const DEFAULT_HOLIDAY_RATE = 1.5;

/** Longest name an account can have. */
export const MAX_USER_NAME = 80;

/** Longest job name on a shift. */
export const MAX_SHIFT_NAME = 120;
