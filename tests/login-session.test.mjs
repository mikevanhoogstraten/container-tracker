import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLoginSessionStorage} from '../src/login-session.js';
const origin='https://preview.supabase.invalid';
function backing(){
 const values=new Map();
 return {getItem:key=>values.get(key)??null,setItem:(key,val)=>values.set(key,val),removeItem:key=>values.delete(key)};
}
test('without opt-in a session survives reload but not a fresh tab',()=>{
 const localStorage=backing(), sessionStorage=backing();
 const {storage,storageKey,setRemember}=createLoginSessionStorage(origin,{localStorage,sessionStorage});
 setRemember(false);storage.setItem(storageKey,'tab-only');
 assert.equal(localStorage.getItem(storageKey),null);
 assert.equal(createLoginSessionStorage(origin,{localStorage,sessionStorage}).storage.getItem(storageKey),'tab-only');
 assert.equal(createLoginSessionStorage(origin,{localStorage,sessionStorage:backing()}).storage.getItem(storageKey),null);
});
test('opt-in survives reopening, including refreshed sessions; sign out clears it',()=>{
 const localStorage=backing(),sessionStorage=backing();
 const {storage,storageKey,setRemember}=createLoginSessionStorage(origin,{localStorage,sessionStorage});
 setRemember(true);storage.setItem(storageKey,'initial');
 assert.equal(storageKey,'sb-preview-auth-token');
 const reopened=createLoginSessionStorage(origin,{localStorage,sessionStorage:backing()});
 assert.equal(reopened.storage.getItem(storageKey),'initial');
 reopened.storage.setItem(storageKey,'refreshed');
 assert.equal(localStorage.getItem(storageKey),'refreshed');
 reopened.storage.removeItem(storageKey);
 assert.equal(storage.getItem(storageKey),null);
 assert.equal(localStorage.getItem(storageKey),null);
});
test('existing Supabase sessions still reopen; unreadable storage falls back to the tab',()=>{
 const localStorage=backing(),sessionStorage=backing();
 const {storageKey}=createLoginSessionStorage(origin,{localStorage,sessionStorage});
 localStorage.setItem(storageKey,'legacy');
 assert.equal(createLoginSessionStorage(origin,{localStorage,sessionStorage}).storage.getItem(storageKey),'legacy');
 const blocked={sessionStorage,get localStorage(){throw new Error('storage blocked')}};
 const next=createLoginSessionStorage(origin,blocked);
 next.setRemember(true);next.storage.setItem(storageKey,'fallback');
 assert.equal(next.storage.getItem(storageKey),'fallback');
 assert.equal(sessionStorage.getItem(storageKey),'fallback');
});
