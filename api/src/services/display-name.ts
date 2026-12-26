// Uppercase word starts only. Preserve acronyms, mixed case and uncased scripts.
export function displayName(value:unknown){
  return String(value??'').trim().replace(/ +/g,' ')
    .replace(/(^|[\s.'’\-])(\p{Ll})/gu,(_,prefix,letter)=>prefix+letter.toUpperCase());
}
