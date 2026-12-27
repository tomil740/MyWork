

export interface ArchiveStat {
  untilDate: string; // ISO date
  startDate: string; // ISO date;
  declarationDates: number;
  daySum: number;
  general: number;
  work: number;
  learning?: number;
  evaluation?: number;
  uid:string;
}


