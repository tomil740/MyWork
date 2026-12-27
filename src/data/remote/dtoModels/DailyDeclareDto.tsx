export interface DailyDeclareDto {
  date: string; // ISO string or Firebase Timestamp
  uid: string;
  general: number;
  work: number;
  learning?: number;
  evaluation?: number;
}
