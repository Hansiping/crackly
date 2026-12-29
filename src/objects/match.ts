import type {Worry} from '../contract'

// Specific situations take precedence over a generic "work" or "stress".
export function matchWorry(value:string): Worry | undefined {
  const text=value.normalize('NFKC').toLowerCase()
  if(/抢票|搶票|门票|演唱会|候补|售罄|车票|票没了|票务|\b(tickets?|presale|sold out|ticketmaster)\b/.test(text))return 'ticket'
  if(/早起|起床|睡|失眠|熬夜|闹钟|鬧鐘|周一|星期一|上班|累死|困死|\b(wak(e|ing) up|sleep\w*|insomnia|monday\w*|alarm\w*|exhausted|tired)\b/.test(text))return 'alarm'
  if(/卡顿|太慢|卡死|窗口|报错|崩溃|登录|代码|加班|老板|工作|实习|开会|评论区|杠精|吵架|限额|\b(esc|ai|bugs?|lag\w*|slow|tabs?|login|log in|codex|claude|chatgpt|work|boss|meetings?|overtime|deadline\w*|trolls?|comments?)\b/.test(text))return 'escape'
}
