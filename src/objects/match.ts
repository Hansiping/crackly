import type {Worry} from '../contract'
export function matchWorry(value:string): Worry | undefined {
  const text=value.normalize('NFKC').toLowerCase()
  if(/额度|額度|限额|限額|限流|次数用完|五个小时|5\s*小时|codex|tokens?|credits?|quota|usage limit|rate.limit|out of runs|5h limit/.test(text))return 'limit'
  if(/失恋|分手|心碎|不回|感情|前任|傷心|伤心|爱情|想他|想她|难过|💔|heart|break.?up|ghosted|love|dumped|my ex|left on read/.test(text))return 'heart'
  if(/早起|起床|睡|失眠|熬夜|闹钟|鬧鐘|周一|星期一|上班|累死|困死|\b(wak(e|ing) up|sleep\w*|insomnia|monday\w*|alarm\w*|exhausted|tired)\b/.test(text))return 'alarm'
}
