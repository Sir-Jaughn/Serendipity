export function randomHex(bytes){
 if(!Number.isInteger(bytes)||bytes<1||bytes>256)throw new Error('Invalid identifier size.');
 const data=new Uint8Array(bytes);globalThis.crypto.getRandomValues(data);
 return Array.from(data,value=>value.toString(16).padStart(2,'0')).join('');
}
