// Store Supabase sessions, never the user's password. Unchecked stays in
// this tab; checked survives reopening the same browser/web app.
export function createLoginSessionStorage(origin, browser = globalThis) {
 const storageKey = `sb-${new URL(origin).hostname.split('.')[0]}-auth-token`;
 let remember = null;
 const memory = new Map();
 const read = (store, key) => {
  try { return browser[store].getItem(key); } catch { return null; }
 };
 const remove = (store, key) => {
  try { browser[store].removeItem(key); } catch { /* Storage may be disabled. */ }
 };
 const write = (store, key, value) => {
  try { browser[store].setItem(key, value); return true; } catch { return false; }
 };
 // Keep existing sessions saved by Supabase's previous default adapter.
 const useLocal = () => remember ?? (
  read('sessionStorage', storageKey) === null && read('localStorage', storageKey) !== null
 );
 return {
  storageKey,
  setRemember(checked) { remember = checked; },
  storage: {
   getItem(key) {
    return memory.get(key) ?? (useLocal()
     ? read('localStorage', key) ?? read('sessionStorage', key)
     : read('sessionStorage', key));
   },
   setItem(key, value) {
    const persistent = useLocal();
    memory.delete(key);
    if (persistent && write('localStorage', key, value)) {
     remove('sessionStorage', key);
    } else {
     remove('localStorage', key);
     if (!write('sessionStorage', key, value)) memory.set(key, value);
    }
   },
   removeItem(key) {
    memory.delete(key);
    remove('localStorage', key);
    remove('sessionStorage', key);
   },
  },
 };
}
