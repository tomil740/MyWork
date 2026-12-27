import { atom, DefaultValue } from "recoil";
import type { DailyDeclare } from "../models/DailyDeclare";
import { normalizeDeclare } from "../util/declareValues";

const loadFromLocalStorage = (key: string) => {
  const data = localStorage.getItem(key);
  return data ? JSON.parse(data) : [];
};

const saveToLocalStorage = (key: string, value: any) => {
  localStorage.setItem(key, JSON.stringify(value));
};

// Cached weeks may predate learning/evaluation.
const loadLiveWeekFromLocalStorage = (): DailyDeclare[] => {
  const data = loadFromLocalStorage("liveweekstate");
  return Array.isArray(data)
    ? data.map((item: DailyDeclare) => normalizeDeclare(item))
    : [];
};

export const LiveWeekState = atom<DailyDeclare[]>({
  key: "liveweekstate",
  default: loadLiveWeekFromLocalStorage(),
  effects: [
    ({ onSet }) => {
      onSet((newValue) => {
        if (!(newValue instanceof DefaultValue)) {
          saveToLocalStorage("liveweekstate", newValue);
        }
      });
    },
  ],
});


export const WeeksSums = atom({
  key: "weekssums",
  default: loadFromLocalStorage("weekssums"),
  effects: [
    ({ onSet }) => {
      onSet((newValue) => {
        if (!(newValue instanceof DefaultValue)) {
          saveToLocalStorage("weekssums", newValue);
        }
      });
    },
  ],
});
