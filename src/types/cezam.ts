export interface UvrRule {
  country: string;
  calculateType: number;
  passportType: number;
  visaStatus: number;
  day: number;
  longStay: number;
  oneTime: number;
  visaFeeEnabled: number;
}

export interface AuhRule {
  country: string;
  firstMonth: number;
  monthStep: number;
  dayStart: number;
  dayStep: number;
  currency: string;
}

export interface TgvhRule {
  year: string;
  price: number;
}

export interface TkodRule {
  code: string;
  penaltyTime: number;
  start: number;
  finish: number;
  idariCode: string;
  paidType: number;
}

export interface CezamParams {
  v137IdariCeza: number;
  fGrubuDay9Kat: number;
  kabahatlerM32Ceza: number;
}

export interface CezamData {
  version: number;
  generatedAt: string | null;
  params: CezamParams;
  exchange: Record<string, number>;
  defterPrice: number;
  embeddedCountries: string[];
  tgvh: TgvhRule[];
  uvr: UvrRule[];
  auh: AuhRule[];
  tkod: TkodRule[];
}

export interface DateRange {
  entry: Date; // UTC midnight
  exit: Date;  // UTC midnight
}

export interface EntryExitRow {
  id: string;
  entry: string; // DD.MM.YYYY
  exit: string;  // DD.MM.YYYY
}

export interface ManualCalculationSettings {
  oneTime: number;
  longStay: number;
  firstMonth: number;
  monthStep: number;
  dayStart: number;
  dayStep: number;
  currency: string;
}

export interface PrintAuthoritySettings {
  borderGate: string;
  valilik: string;
  buro: string;
  officerTitle: string;
  legalNoticeText: string;
  legalAppealText: string;
}

export interface PenaltySettings {
  country: string;
  passport: number;
  visa: number;
  consularVisaDays: number;
  calculateType: number;
  adultType: number;
  entryExitPairs: DateRange[];
  manualRule: UvrRule;
  manualAuh: AuhRule;
  exchange: Record<string, number>;
  defterPrice: number;
  visaFee: number;
  paymentType: number;
}

export interface TripStayBreakdown {
  entry: Date;
  exit: Date;
  rawDays: number;
  countedDays: number;
}

export interface PenaltyResult {
  stayDays: number;
  allowedStayDays: number;
  penaltyMonths: number;
  penaltyDays: number;
  violationDays: number;
  ticketText: string;
  referenceExitDate: Date;
  shouldExitDate: Date;
  hasEntryBan: boolean;
  schengenReEntryDate: Date;
  earliestReEntryDate: Date;
  penaltyAmount: number;
  currency: string;
  exchangeRate: number;
  penaltyTry: number;
  visaFee: number;
  defter: number;
  administrativeFine: number;
  total: number;
  tahditCode: string;
  idariTahditCode: string;
  tahditPenaltyDays: number;
  tripBreakdowns?: TripStayBreakdown[];
}

export interface PaymentOption {
  value: number;
  label: string;
}

export type PlanCode = 'standard' | 'silver' | 'gold' | 'admin';

export interface PlanDefinition {
  code: PlanCode;
  nameKey: string;
  dailyLimit: number; // 0 = unlimited
  limitKey: string;
  descKey: string;
}

export interface LocalUserRecord {
  uid?: string;
  email: string;
  name?: string;
  picture?: string;
  authProvider?: 'google' | 'password';
  password?: string;
  role: 'admin' | 'user';
  planCode: PlanCode;
  planName: string;
  dailyLimit: number;
  subscriptionExpiresAtIso: string;
  usedToday: number;
  lastUsageDate: string; // YYYY-MM-DD
}

export interface InviteRecord {
  email: string;
  planCode: PlanCode;
  planName: string;
  role: 'admin' | 'user';
  dailyLimit: number;
  days: number;
  subscriptionExpiresAtIso: string;
}
