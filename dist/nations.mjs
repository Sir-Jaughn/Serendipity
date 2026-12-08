// Representative early-1810s dress. These are visual identities, not stat bonuses.
export const NATIONS=Object.freeze({
 britain:{name:'Great Britain',adjective:'British',coat:'#b53c36',facing:'#243e63',trousers:'#b7b6ad',light:'#294b36',cavalry:'#29436a',gunner:'#283e5c',metal:'#c7a45b',standard:'#a73232',head:'stovepipe'},
 austria:{name:'Austrian Empire',adjective:'Austrian',coat:'#e5dfc9',facing:'#ae3537',trousers:'#e0dcc8',light:'#777e67',cavalry:'#31584b',gunner:'#78543d',metal:'#c9ac63',standard:'#e4bb43',head:'shako'},
 russia:{name:'Russian Empire',adjective:'Russian',coat:'#274a37',facing:'#b23c38',trousers:'#d6d2bc',light:'#31533b',cavalry:'#2e533e',gunner:'#294436',metal:'#c5aa61',standard:'#e5e0c9',head:'kiwer'},
 france:{name:'French Empire',adjective:'French',coat:'#263e64',facing:'#b33c3d',trousers:'#dedbc7',light:'#2c456c',cavalry:'#365e65',gunner:'#273d60',metal:'#c4a45a',standard:'#294f87',head:'shako'},
 prussia:{name:'Kingdom of Prussia',adjective:'Prussian',coat:'#263b56',facing:'#bc3c37',trousers:'#949896',light:'#305045',cavalry:'#29405a',gunner:'#263946',metal:'#c0aa65',standard:'#eee9d9',head:'shako'}
});
export const validNation=n=>typeof n==='string'&&Object.hasOwn(NATIONS,n);
export const nationId=n=>validNation(n)?n:'france';
export function uniform(n,kind='line'){
 const id=nationId(n),base=NATIONS[id],p={...base,head:base.head};
 if(kind==='light')p.coat=base.light;
 if(['hussar','lancer','carabiner','cuirassier','commander'].includes(kind))p.coat=base.cavalry;
 if(['field','heavy','howitzer'].includes(kind))p.coat=base.gunner;
 if(kind==='hussar')p.head='busby';
 if(kind==='lancer')p.head='czapka';
 if(kind==='cuirassier')p.head='helmet';
 if(kind==='commander')p.head='bicorne';
 if(kind==='guard')p.head=['france','britain'].includes(id)?'bearskin':base.head;
 if(kind==='grenadier'&&id==='austria')p.head='bearskin';
 if(id==='austria'&&['cuirassier','carabiner','commander'].includes(kind))p.coat=base.coat;
 if(id==='austria'&&kind==='light')p.head='helmet';
 if(id==='france'&&kind==='carabiner')p.coat='#dcd8c2';
 if(id==='britain'&&['cuirassier','commander'].includes(kind))p.coat=base.coat;
 if(['austria','russia','france'].includes(id)&&kind==='carabiner')p.head='helmet';
 if(id==='russia'&&kind==='cuirassier')p.coat='#e5dfc9';
 if(id==='prussia'&&kind==='cuirassier')p.coat='#e5dfc9';
 if(id==='prussia'&&kind==='hussar'){p.coat='#24292c';p.metal='#c2c4bd';}
 if(id==='france'&&['commander','cuirassier','lancer'].includes(kind))p.coat=base.coat;
 p.armored=(kind==='cuirassier'&&id!=='britain')||(id==='france'&&kind==='carabiner');
 p.lapel=kind==='line'&&id==='france'?'#e8e2cc':null;
 return p;
}
export const PORTRAIT_KINDS=['line','light','grenadier','guard','hussar','cuirassier','lancer','carabiner','commander','artillery','ammo','medical'];
export function nationalPortrait(kind,n){return `assets/portraits/nations/${nationId(n)}/${['field','heavy','howitzer'].includes(kind)?'artillery':kind}.webp`;}
