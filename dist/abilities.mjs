export const ABILITIES={
 line:{name:'Disciplined volley',icon:'V',cooldown:20,description:'Arm the next stationary volley for 25% more damage. Cooldown begins when fired.'},
 light:{name:'Skirmish',icon:'S',toggle:true,description:'Loose order and fire on the move. Automatically fall back from threats within 16 field units; vulnerable to cavalry.'},
 grenadier:{name:'Throw grenades',icon:'G',range:12,cooldown:25,description:'Three grenade volleys per battle. Throw at the closest enemy in the forward cone within 12 units. A delayed blast damages enemies within 4 units.'},
 guard:{name:'Rally the line',icon:'+',range:12,cooldown:30,description:'Restore 10 morale to the two most shaken active allies within 12 units.'},
 hussar:{name:'Flanking ride',icon:'F',cooldown:30,description:'For 10 seconds: 30% faster movement and 25% stronger charges. Costs 15 stamina.'},
 cuirassier:{name:'Shock charge',icon:'C',cooldown:30,description:'For 10 seconds: 35% stronger charges. Costs 15 stamina.'},
 lancer:{name:'Lower lances',icon:'L',cooldown:25,description:'For 10 seconds: 35% stronger charges. Costs 15 stamina.'},
 carabiner:{name:'Harassing fire',icon:'H',cooldown:30,description:'For 12 seconds: reload 35% faster, including while riding.'},
 field:{name:'Canister shot',icon:'C',range:16,cooldown:20,description:'Fire into the forward cone within 16 units, hitting up to three enemy regiments. Requires a loaded, deployed battery and consumes one ammunition.'},
 heavy:{name:'Prepared roundshot',icon:'B',cooldown:30,description:'Arm the next roundshot for 50% more damage. Requires a loaded, deployed battery.'},
 howitzer:{name:'Explosive barrage',icon:'E',cooldown:35,description:'Arm the next shell for 50% more damage and a larger blast. Requires a loaded, deployed battery.'},
 ammo:{name:'Resupply regiment',icon:'A',range:12,cooldown:15,description:'Deliver up to 75 ammunition to a nearby depleted regiment. Automatic deliveries of up to 50 continue within 8 units every 20 seconds. Finite stock: 12,000.'},
 medical:{name:'Field dressing',icon:'+',range:12,cooldown:20,description:'Restore up to 24 HP to a nearby wounded fighting regiment. Automatic treatment of up to 12 HP continues within 8 units every 20 seconds. Finite stock: 600.'}
};
export const STOCK={ammo:12000,medical:600};
