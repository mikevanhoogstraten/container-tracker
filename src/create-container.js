export const emptyContainerDraft=Object.freeze({
 container_number:'',bl_number:'',vessel:'',voyage_number:'',discharge_port_code:'',eta:'',etd:''
});
const text=value=>String(value??'').trim();
export function containerValues(draft,carrier){
 const container_number=text(draft.container_number).replace(/\s+/g,'').toUpperCase();
 const voyage_number=text(draft.voyage_number).toUpperCase();
 const discharge_port_code=text(draft.discharge_port_code).toUpperCase();
 if(!/^[A-Z]{4}[0-9]{7}$/.test(container_number))throw new Error('Gebruik vier letters en zeven cijfers voor het containernummer.');
 if(voyage_number&&!/^[A-Z0-9][A-Z0-9./_-]{0,39}$/.test(voyage_number))throw new Error('Controleer het voyagenummer. Gebruik letters, cijfers of / . _ -.');
 if(discharge_port_code&&!/^[A-Z]{2}[A-Z2-9]{3}$/.test(discharge_port_code))throw new Error('Gebruik een loshavencode zoals NLRTM.');
 const vessel=text(draft.vessel),bl_number=text(draft.bl_number);
 if(vessel.length>150||bl_number.length>100)throw new Error('Controleer de lengte van de scheepsnaam en de B/L- of boekingsreferentie.');
 return {container_number,bl_number,vessel,voyage_number:voyage_number||null,discharge_port_code:discharge_port_code||null,carrier_override:carrier||null,eta:draft.eta||null,etd:draft.etd||null};
}

// Save first. Failure to contact the tracking service must never turn a saved
// container into a reported failure to add (leading to duplicate attempts).
export async function saveAndStartEta({save,lookup,values,onSaved}){
 const result=await save(values);
 const id=result?.id;
 if(!id)throw new Error('Container is niet opgeslagen.');
 onSaved?.(id);
 try{return {id,data:await lookup(id),error:null};}
 catch(error){return {id,data:null,error};}
}
