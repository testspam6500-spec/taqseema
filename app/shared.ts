export const fields = ["ملعب النجوم", "ملعب المدينة", "ملعب آرينا"];
export const jokes = [
  "اللي يتأخر هيلعب حارس! 🧤",
  "ممنوع الاعتزال بعد أول شوط 😂",
  "الـ VAR في إجازة، خلّينا حبايب 😅",
  "اللي يضيّع بلنتي عليه العصير 🧃",
  "هنجري ورا الكورة وننسى الهموم ⚽",
];
export const voteOptions = ["yes","no"] as const;
// Older matches can contain a third response. Preserve those records in the archive.
export const answers = { yes: "جاي", no: "مش جاي", maybe: "يمكن" } as const;
export type Answer = keyof typeof answers;
export type Draft = {
  field: string; photo: number; starts: number; zone: string; capacity: number; joke: number;
};
export type Match = Draft & {squad:string; round:number; blue:number|null; white:number|null};
export type Vote = {name:string; answer:Answer};
export type Game = {
  title:string; manager:boolean; match:Match; latest:number;
  me: (Vote & {rating:number|null}) | null;
  voters: Vote[] | null;
  counts: Record<Answer,number>;
  average:number|null; ratings:number;
};
export type Archive = Pick<Match,"field"|"round"|"starts"|"zone"|"photo"|"blue"|"white">;
export function dayText(starts:number, timeZone:string, showYear=true) {
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn",{
    weekday:"long",day:"numeric",month:"long",year:showYear?"numeric":undefined,timeZone
  }).format(starts);
}
export function hourText(starts:number, timeZone:string) {
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn",{hour:"numeric",minute:"2-digit",hour12:true,timeZone}).format(starts);
}
export function localDay(date:Date) {
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,"0")).join("-");
}
export function plusDays(date:Date, n:number) {
  return new Date(date.getFullYear(),date.getMonth(),date.getDate()+n,12);
}
