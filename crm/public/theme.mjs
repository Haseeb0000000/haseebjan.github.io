// Preferences are local to the browser and never written to customer records.
export const themeStorageKey='hh.crm.color-theme.v1';
export const validTheme=value=>value==='light'?'light':'dark';
export const oppositeTheme=value=>validTheme(value)==='dark'?'light':'dark';
export function readTheme(storage){try{return validTheme(storage?.getItem(themeStorageKey));}catch{return 'dark';}}
export function rememberTheme(storage,value){const theme=validTheme(value);try{storage?.setItem(themeStorageKey,theme);}catch{}return theme;}
